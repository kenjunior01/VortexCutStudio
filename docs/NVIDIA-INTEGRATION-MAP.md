# Mapa de integração NVIDIA

Atualizado em 8 de dezembro de 2026. As URLs abaixo apontam para a documentação oficial consultada.

## Regra de arquitetura

O VortexCut Studio é uma aplicação Windows desktop. Efeitos em tempo real e operações que devem funcionar sem upload devem usar o NVIDIA Video Effects (VFX) SDK local. Assistência de conteúdo, visão, embeddings, reranking e geração podem usar NVIDIA NIM por HTTPS, com consentimento explícito e fallback local/offline.

Não colocar a API key NVIDIA no cliente distribuído. A opção segura é um serviço de mediação próprio, ou uma chave fornecida pelo utilizador guardada no Windows Credential Manager. O cliente deve redigir prompts, nomes de ficheiros e metadados sensíveis nos logs.

## Integrações locais prioritárias

O NVIDIA VFX SDK documenta AI Green Screen, Background Blur, Upscale, Webcam Denoising, Video Relighting, Video Super Resolution, Video Frame Generation e TrueHDR. A documentação também descreve a criação de filtros com `NvVFX_CreateEffect`, configuração de modelo, CUDA stream, buffers `NvCVImage` e execução em GPU.

Ordem sugerida:

1. AI Green Screen + Background Blur para recorte e substituição de fundo.
2. Video Super Resolution e Upscale para exportação.
3. Webcam Denoising para captura.
4. Video Relighting e TrueHDR como efeitos avançados.
5. Video Frame Generation apenas depois de validação de sincronização áudio/vídeo.

A integração deve ficar atrás de um adaptador C/C++ ou plugin isolado, com deteção de GPU, versão do driver, disponibilidade dos modelos e fallback OpenCV/FFmpeg.

## APIs NIM remotas prioritárias

### Assistente editorial

Usar o endpoint compatível com chat `POST https://integrate.api.nvidia.com/v1/chat/completions` para comandos como resumir um clipe, sugerir cortes, criar títulos e gerar descrições. O modelo deve ser configurável e a aplicação deve validar saída estruturada antes de alterar a timeline.

### Visão e multimodalidade

As APIs multimodais listam modelos com entrada visual e textual, incluindo `meta/llama-3.2-11b-vision-instruct` e `meta/llama-3.2-90b-vision-instruct`. Casos de uso: descrever frames, procurar cenas por texto, gerar alt text e verificar consistência de um storyboard.

### Embeddings e pesquisa na biblioteca

As APIs de Retrieval incluem embeddings de texto, imagem e multimodais, além de reranking. Priorizar um modelo multimodal como `nvidia/nvclip` ou um modelo `nemotron` multimodal quando disponível no plano do utilizador. Indexar thumbnails, transcrições e metadados; usar reranking antes de apresentar resultados.

### Geração visual

As APIs visuais listam modelos de imagem e `stabilityai/stable-video-diffusion`. Esta integração deve ser opt-in, separar geração de edição não destrutiva e guardar o modelo, prompt redigido, parâmetros e hash do resultado em `ai_jobs`.

### Segurança de conteúdo

As APIs multimodais também listam modelos NVIDIA Nemotron de content safety. Executar uma verificação antes de inserir assets gerados na biblioteca partilhada, com política configurável e revisão humana para resultados ambíguos.

## Contrato interno recomendado

```text
AiProvider
  list_models() -> ModelCatalog
  analyze_asset(asset_ref, prompt, options) -> AnalysisResult
  embed_asset(asset_ref, options) -> EmbeddingResult
  rerank(query, candidates, options) -> RankedCandidates
  generate_image(prompt, references, options) -> GeneratedAsset
  cancel(job_id) -> None
```

Cada operação deve suportar `timeout`, `retry_policy`, `redaction_policy`, `offline_allowed` e `correlation_id`. Erros HTTP, limite de taxa, indisponibilidade de modelo e falhas de validação de esquema devem ser tipos distintos.

## O que está em falta no repositório atual

Não há implementação NVIDIA existente para atualizar: não existem dependências, cliente HTTP, plugin, configurações, testes ou endpoints versionados neste checkout. O próximo commit de código só deve ser feito depois de o repositório de fonte ser publicado.

## Critérios de aceitação NVIDIA

- A app inicia sem GPU NVIDIA e sem internet.
- Nenhuma chave aparece em logs, ficheiros de projeto ou binários.
- Um job cancelado não altera a timeline parcialmente.
- O utilizador sabe quando um asset sai do computador.
- Timeouts e retries têm limites.
- O resultado remoto inclui modelo, versão, parâmetros e checksum.
- Efeitos locais têm fallback e teste de regressão em pelo menos uma GPU NVIDIA suportada.

## Fontes oficiais

- [NVIDIA NIM Models](https://docs.api.nvidia.com/nim/reference/models-1)
- [NVIDIA NIM LLM APIs](https://docs.api.nvidia.com/nim/reference/llm-apis)
- [NVIDIA NIM Visual Models APIs](https://docs.api.nvidia.com/nim/reference/visual-models-apis)
- [NVIDIA NIM Multimodal APIs](https://docs.api.nvidia.com/nim/reference/multimodal-apis)
- [NVIDIA NIM Retrieval APIs](https://docs.api.nvidia.com/nim/reference/retrieval-apis)
- [NVIDIA Video Effects SDK User Guide](https://docs.nvidia.com/maxine/vfx/index.html)
- [NVIDIA Video Effects SDK Programming Guide](https://docs.nvidia.com/deeplearning/maxine/vfx-sdk-programming-guide/index.html)
