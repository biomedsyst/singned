# Assinador de Documentos (PWA)

Assina PDFs (ou imagens) com carimbo de validação eletrônica. **Tudo roda no navegador**: nenhum arquivo é enviado a servidor.

## Publicar no GitHub Pages
1. Crie um repositório e envie o conteúdo desta pasta para a raiz (`index.html`, `app.js`, `sw.js`, `libs/`, `icons/`…).
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `/ (root)`.
3. Acesse `https://SEU-USUARIO.github.io/NOME-DO-REPO/` e use "Instalar"/"Adicionar à tela inicial".

Todos os caminhos são relativos, então funciona em subpasta. A cada nova publicação, aumente `VERSION` em `sw.js` para forçar atualização do cache.

## Como funciona
- **Assinatura**: desenhada ou importada de imagem; guardada em IndexedDB (neste navegador).
- **Documento**: PDF (PDF.js para visualizar, pdf-lib para gravar) ou imagem convertida em PDF.
- **Validação**: SHA-256 do original e do assinado + ID + data/hora no carimbo e nos metadados do PDF; a aba *Validar* confere o arquivo contra o registro local.
- **Salvar**: documento assinado e registro ficam no IndexedDB; download opcional.

## Limite importante
É assinatura eletrônica **simples** (carimbo + hash + registro local). Não é assinatura digital com certificado (ICP-Brasil/PAdES) e só valida no dispositivo onde foi assinada.

Bibliotecas incluídas em `libs/`: pdf.js 4.10.38 (Apache-2.0) e pdf-lib 1.17.1 (MIT).
