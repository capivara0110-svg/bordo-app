# BORDO - Supabase Setup

## Objetivo

Preparar o BORDO para rodar com Supabase Free agora e migrar para Pro depois sem trocar arquitetura.

## Banco

O backend ja usa Postgres quando `DATABASE_URL` esta configurado. No Supabase:

1. Crie um projeto.
2. Copie a connection string do Postgres Pooler.
3. Configure `DATABASE_URL` no Railway/Vercel/backend.
4. Suba a API. O arquivo `server/database.cjs` cria tabelas, colunas e indices automaticamente.

Todas as tabelas operacionais usam `empresa_id`, que e a base do multiempresa/multimarina.

## Storage

Crie um bucket chamado `bordo-fotos`.

Configure:

```env
BORDO_STORAGE_PROVIDER=supabase
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
SUPABASE_STORAGE_BUCKET=bordo-fotos
BORDO_MAX_PHOTO_BYTES=900000
```

O backend salva fotos no caminho:

```text
empresa-{empresa_id}/{tipo}/{referencia_id}/{timestamp}-{hash}-{categoria}.jpg
```

O banco guarda apenas metadados: URL, categoria, legenda, provider, storage key, mime type e tamanho.

## Planos e retencao

Padrao atual:

- Gratis: 100 MB fotos, fotos 1 mes, OS 1 ano.
- Profissional: 2 GB fotos, fotos 2 anos, OS 5 anos.
- Marina Essencial: 10 GB fotos, fotos 2 anos, OS 5 anos.
- Marina Pro: 25 GB fotos, fotos 5 anos, OS 5 anos.
- Empresa / Estaleiro: 100 GB fotos, fotos 5 anos, OS 5 anos.

As OS ficam arquivadas. Fotos antigas devem ser mantidas conforme plano ou exportadas antes de limpeza futura.

## Fases de escala

1. MVP / piloto: Supabase Free ou Pro pequeno, poucas empresas.
2. Dezenas/centenas de empresas: Supabase Pro, backups e storage monitorado.
3. Milhares de empresas: monitoramento, jobs de arquivamento e storage otimizado.
4. 10 mil empresas: infraestrutura seria, cache, filas, limites por plano e observabilidade.

## Importante

Nunca exponha `SUPABASE_SERVICE_ROLE_KEY` no frontend. Ela deve existir apenas no backend.
