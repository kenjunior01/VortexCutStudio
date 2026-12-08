# VortexCut Studio — auditoria de preparação para o upgrade

## Estado confirmado

O repositório público `kenjunior01/VortexCutStudio` está na versão 16.1.0 e contém o instalador/documentação de release, mas não contém o código-fonte da aplicação. A árvore atual tem apenas ficheiros na raiz: README, notas de release, licença, avisos de terceiros e imagens de preview. Também não existem migrações, modelos de dados, dependências, testes executáveis ou endpoints de API neste checkout.

Por isso, não é seguro declarar que o upgrade da aplicação ou a base de dados foi implementado. Fazer isso exigiria inventar a stack e substituir componentes que não estão versionados.

## O que já fica preparado neste repositório

- arquitetura de dados proposta em `docs/DATABASE-ARCHITECTURE.md`;
- mapa de integrações NVIDIA em `docs/NVIDIA-INTEGRATION-MAP.md`;
- critérios de aceitação para transformar a especificação em código;
- decisão explícita de separar APIs remotas NIM da aceleração local NVIDIA Maxine/VFX.

## Bloqueio de implementação

Para implementar de facto, publique ou anexe o repositório de código-fonte que gera o instalador. O mínimo necessário é:

1. projeto Python/PySide6, C++ ou outro código de aplicação;
2. ficheiros de dependências e instruções de build Windows;
3. ponto de entrada do instalador e pipeline de empacotamento;
4. modelo de persistência atual, se existir;
5. licença que permita distribuir os novos SDKs/dependências NVIDIA;
6. hardware-alvo e política para uso de GPU local versus inferência remota.

## Sequência recomendada quando o código estiver disponível

1. Criar uma camada de serviços com interfaces estáveis para armazenamento, filas e provedores de IA.
2. Introduzir SQLite local com WAL para projetos offline e PostgreSQL opcional para equipas/sincronização.
3. Migrar projetos, media, timelines, jobs e preferências através de migrações versionadas, nunca com alterações destrutivas automáticas.
4. Integrar primeiro Maxine/VFX para efeitos locais de vídeo e depois NIM para funções remotas de assistência, visão, embeddings e geração.
5. Adicionar telemetria opt-in, logs redigidos e limites de custo/tempo por job.
6. Executar testes de regressão de edição, renderização, migração e recuperação antes de publicar uma nova versão.

## Critério de pronto

O upgrade só deve ser considerado concluído quando o código-fonte, as migrações, os testes de integração e o instalador reproduzível estiverem no mesmo fluxo versionado. Esta documentação é uma preparação técnica; não substitui a implementação que está ausente do repositório público.
