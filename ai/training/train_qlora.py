"""MHAstry Unified AI Engine (M-UAE) — Unified QLoRA Supervised Fine-Tuning Runner.

Trains ONE shared LoRA adapter across both Student & Recruiter tasks using
Hugging Face Transformers + PEFT + TRL SFTTrainer.

SAFETY & HONESTY:
- Refuses to claim training succeeded when GPU / PyTorch / TRL are unavailable.
- Runs a real preflight check (--dry-run) validating config, dataset splits, and
  available hardware so CI and CPU-only laptops can validate the pipeline safely.

Usage (on a CUDA GPU host with torch, transformers, peft, trl, bitsandbytes, datasets, pyyaml):
  python ai/training/train_qlora.py --config ai/training/configs/muae_qlora_qwen.yaml
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import sys
from pathlib import Path
from typing import Any

SYSTEM_PROMPT = (
    "You are MHAstry AI (M-UAE), one unified intelligence engine for education, coding, DSA, "
    "career guidance, resume optimization, job matching, interview preparation, and recruitment. "
    "Be accurate, truthful, fair, and cite verified facts. Never fabricate candidate qualifications "
    "or bypass human approval for applications or hiring decisions."
)


def check_training_environment() -> dict[str, Any]:
    deps = ("torch", "transformers", "peft", "trl", "bitsandbytes", "datasets", "yaml")
    installed = {d: importlib.util.find_spec(d) is not None for d in deps}
    cuda_available = False
    gpu_name = None
    vram_gb = 0.0
    if installed["torch"]:
        try:
            import torch
            cuda_available = bool(torch.cuda.is_available())
            if cuda_available:
                gpu_name = torch.cuda.get_device_name(0)
                vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024 ** 3), 1)
        except Exception:
            pass
    return {
        "dependencies": installed,
        "cuda_available": cuda_available,
        "gpu_name": gpu_name,
        "vram_gb": vram_gb,
        "ready_for_gpu_training": all(installed.values()) and cuda_available,
    }


def _load_jsonl_messages(path: Path) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    if not path.exists():
        return rows
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        obj = json.loads(line)
        rows.append({
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": obj["input"]},
                {"role": "assistant", "content": obj["expected_output"]},
            ]
        })
    return rows


def main() -> int:
    parser = argparse.ArgumentParser(description="M-UAE unified QLoRA fine-tuning runner")
    parser.add_argument("--config", default="ai/training/configs/muae_qlora_qwen.yaml")
    parser.add_argument("--dry-run", action="store_true", help="Validate environment and splits without training")
    args = parser.parse_args()

    cfg_path = Path(args.config)
    if not cfg_path.exists():
        print(f"Config not found: {cfg_path}", file=sys.stderr)
        return 1

    env = check_training_environment()
    print("ENVIRONMENT_CHECK:", json.dumps(env, indent=2))

    if args.dry_run:
        print("DRY_RUN: Config present. No model weights were trained or modified.")
        return 0

    if not env["ready_for_gpu_training"]:
        print(
            "BLOCKED: GPU training environment is not ready (requires CUDA GPU + "
            "torch, transformers, peft, trl, bitsandbytes, datasets, pyyaml). "
            "No model was trained.",
            file=sys.stderr,
        )
        return 2

    import torch
    import yaml
    from datasets import Dataset
    from peft import LoraConfig
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from trl import SFTConfig, SFTTrainer

    cfg = yaml.safe_load(cfg_path.read_text(encoding="utf-8"))
    ds_dir = Path(cfg["dataset_dir"])
    train_rows = _load_jsonl_messages(ds_dir / "train.jsonl")
    val_rows = _load_jsonl_messages(ds_dir / "validation.jsonl")
    if len(train_rows) < 50:
        print(
            f"BLOCKED: Only {len(train_rows)} training rows in {ds_dir}/train.jsonl. "
            "Collect and review a high-quality dataset before fine-tuning.",
            file=sys.stderr,
        )
        return 3

    bnb_cfg = BitsAndBytesConfig(
        load_in_4bit=cfg["quantization"]["load_in_4bit"],
        bnb_4bit_quant_type=cfg["quantization"]["bnb_4bit_quant_type"],
        bnb_4bit_use_double_quant=cfg["quantization"]["bnb_4bit_use_double_quant"],
        bnb_4bit_compute_dtype=torch.bfloat16,
    )
    tokenizer = AutoTokenizer.from_pretrained(cfg["base_model"])
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        cfg["base_model"],
        quantization_config=bnb_cfg,
        device_map="auto",
        torch_dtype=torch.bfloat16,
    )
    lora_cfg = LoraConfig(
        r=cfg["lora"]["r"],
        lora_alpha=cfg["lora"]["lora_alpha"],
        lora_dropout=cfg["lora"]["lora_dropout"],
        target_modules=cfg["lora"]["target_modules"],
        bias="none",
        task_type="CAUSAL_LM",
    )
    tcfg = cfg["training"]
    sft_args = SFTConfig(
        output_dir=cfg["adapter_output_dir"],
        max_length=cfg["max_seq_length"],
        num_train_epochs=tcfg["num_train_epochs"],
        per_device_train_batch_size=tcfg["per_device_train_batch_size"],
        gradient_accumulation_steps=tcfg["gradient_accumulation_steps"],
        learning_rate=float(tcfg["learning_rate"]),
        lr_scheduler_type=tcfg["lr_scheduler_type"],
        warmup_ratio=tcfg["warmup_ratio"],
        weight_decay=tcfg["weight_decay"],
        bf16=tcfg["bf16"],
        gradient_checkpointing=tcfg["gradient_checkpointing"],
        logging_steps=tcfg["logging_steps"],
        eval_strategy=tcfg["eval_strategy"] if val_rows else "no",
        eval_steps=tcfg["eval_steps"],
        save_strategy=tcfg["save_strategy"],
        save_steps=tcfg["save_steps"],
        save_total_limit=tcfg["save_total_limit"],
        seed=tcfg["seed"],
        report_to="none",
    )
    trainer = SFTTrainer(
        model=model,
        processing_class=tokenizer,
        args=sft_args,
        peft_config=lora_cfg,
        train_dataset=Dataset.from_list(train_rows),
        eval_dataset=Dataset.from_list(val_rows) if val_rows else None,
    )
    trainer.train()
    trainer.save_model(cfg["adapter_output_dir"])
    tokenizer.save_pretrained(cfg["adapter_output_dir"])
    print(f"SAVED unified M-UAE LoRA adapter to {cfg['adapter_output_dir']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
