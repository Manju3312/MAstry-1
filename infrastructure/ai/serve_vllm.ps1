# Local Windows helper to start MAstry Unified AI Engine (M-UAE) via Ollama (no GPU Linux required).
# After launching, set in .env:
#   AI_PRIMARY_PROVIDER=self_hosted
#   SELF_HOSTED_LLM_BASE_URL=http://127.0.0.1:11434/v1
#   SELF_HOSTED_LLM_MODEL=qwen2.5:7b-instruct
param(
    [string]$Model = "qwen2.5:7b-instruct"
)
if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
    Write-Error "Ollama is not installed. Install from https://ollama.com/download or run vLLM on a Linux GPU host via infrastructure/ai/serve_vllm.sh."
    exit 1
}
Write-Host "Pulling/verifying open-weight model: $Model"
ollama pull $Model
Write-Host "Starting Ollama OpenAI-compatible runtime on http://127.0.0.1:11434/v1"
ollama serve
