#!/usr/bin/env bash
# Launch MAstry Unified AI Engine (M-UAE) self-hosted vLLM server (GPU Linux host).
set -euo pipefail

MODEL="${SELF_HOSTED_LLM_MODEL:-Qwen/Qwen2.5-14B-Instruct}"
PORT="${VLLM_PORT:-8000}"
TP_SIZE="${TENSOR_PARALLEL_SIZE:-1}"
MAX_LEN="${MAX_MODEL_LEN:-32768}"
LORA_PATH="${MUAE_LORA_ADAPTER_PATH:-}"

ARGS=(
  --model "$MODEL"
  --dtype bfloat16
  --max-model-len "$MAX_LEN"
  --gpu-memory-utilization 0.90
  --tensor-parallel-size "$TP_SIZE"
  --enable-auto-tool-choice
  --tool-call-parser hermes
  --enable-prefix-caching
  --host 0.0.0.0
  --port "$PORT"
)

if [[ -n "$LORA_PATH" ]]; then
  ARGS+=(--enable-lora --lora-modules "mastry-muae-v1=${LORA_PATH}")
fi

if [[ -n "${SELF_HOSTED_LLM_API_KEY:-}" ]]; then
  ARGS+=(--api-key "$SELF_HOSTED_LLM_API_KEY")
fi

exec vllm serve "${ARGS[@]}"
