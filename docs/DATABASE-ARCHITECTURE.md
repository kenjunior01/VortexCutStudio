# Arquitetura de dados proposta

## Objetivo

A aplicação precisa guardar projetos de vídeo/imagem, media, timelines, camadas, presets, histórico e jobs de renderização sem corromper trabalho offline. A proposta abaixo é agnóstica à UI e só deve ser implementada depois de o código-fonte ser disponibilizado.

## Persistência local

Use SQLite por projeto ou por instalação, com:

- `PRAGMA journal_mode=WAL` para leitura concorrente e recuperação após falha;
- foreign keys ativas;
- migrações numeradas e transacionais;
- índices apenas para consultas medidas;
- blobs de media fora da base, guardados por hash SHA-256;
- cópias de segurança com checkpoint WAL e retenção configurável.

A base guarda metadados e referências. Vídeos, imagens, áudio, thumbnails e renders não devem ser inseridos como BLOB por defeito.

## Entidades mínimas

### `projects`

`id`, `name`, `created_at`, `updated_at`, `app_version`, `schema_version`, `settings_json`.

### `assets`

`id`, `project_id`, `sha256`, `relative_path`, `kind`, `mime_type`, `size_bytes`, `width`, `height`, `duration_ms`, `fps_num`, `fps_den`, `metadata_json`, `created_at`.

Restrições: `sha256` único por projeto; `size_bytes` não negativo; o caminho deve ser relativo e normalizado.

### `timelines`

`id`, `project_id`, `name`, `width`, `height`, `fps_num`, `fps_den`, `sample_rate`, `duration_ms`, `created_at`, `updated_at`.

### `tracks`

`id`, `timeline_id`, `kind`, `position`, `name`, `muted`, `solo`, `volume_db`, `pan`, `settings_json`.

### `clips`

`id`, `track_id`, `asset_id`, `position_ms`, `duration_ms`, `source_in_ms`, `source_out_ms`, `speed`, `transform_json`, `effects_json`, `caption_json`.

### `image_documents` e `image_layers`

Separar o documento de imagem das camadas permite preservar edição não destrutiva. Guardar `blend_mode`, `opacity`, `visible`, `transform_json`, `mask_asset_id` e uma referência ao asset rasterizado quando necessário.

### `presets`

`id`, `project_id`, `kind`, `name`, `payload_json`, `is_builtin`, `created_at`, `updated_at`.

### `render_jobs`

`id`, `project_id`, `timeline_id`, `status`, `priority`, `engine`, `settings_json`, `progress`, `output_asset_id`, `error_code`, `created_at`, `started_at`, `finished_at`.

### `ai_jobs`

`id`, `project_id`, `asset_id`, `provider`, `model`, `operation`, `request_json_redacted`, `status`, `retry_count`, `cost_units`, `created_at`, `finished_at`, `error_code`.

Nunca guardar API keys, prompts com segredos ou dados pessoais não necessários nesta tabela.

## Integridade e recuperação

- Todas as operações de projeto devem usar transações curtas.
- Apagar um projeto deve ser soft-delete primeiro e hard-delete apenas após retenção.
- Um job interrompido deve voltar para `queued` ou `failed_recoverable` no arranque.
- O app deve verificar hashes dos assets quando reabre um projeto.
- Exportações devem ser atómicas: escrever para temporário, validar e só então renomear.
- O esquema deve ter testes de migração `N -> N+1` e rollback documentado quando suportado.

## Sincronização futura

Se for necessário multiutilizador, PostgreSQL deve ser a origem remota, com IDs UUID, `updated_at`, `deleted_at` e versionamento otimista. Media deve ir para storage de objetos com URLs temporárias; a base guarda apenas metadados e checksums. A sincronização deve ser por entidade e revisão, não por cópia indiscriminada do ficheiro SQLite.

## Segurança

API keys ficam no Windows Credential Manager ou num cofre equivalente. Os segredos nunca entram no SQLite, logs, dumps, prompts de diagnóstico ou relatórios. Dados de telemetria devem ser opt-in e redigidos.

## Critérios de aceitação

1. Fechar e reabrir a aplicação durante escrita não perde o projeto.
2. Uma migração falha de forma atómica e deixa a base utilizável.
3. Duplicar o mesmo asset usa o hash sem duplicar o ficheiro.
4. Um render retomado não gera dois outputs válidos para o mesmo job.
5. Um backup restaurado passa uma verificação de integridade e reabre no app.
