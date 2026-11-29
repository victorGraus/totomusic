# TotoMusic — contexto completo do projeto

Documento de transferência: tudo que o app é, como foi construído, por que cada
decisão foi tomada e o que já falhou. Serve como briefing para continuar o
projeto em qualquer conversa, com qualquer IA, do zero.

---

## 1. O que é

PWA pessoal de streaming de música. As músicas ficam numa pasta do Google Drive
do usuário; o app lê a pasta, lista as faixas e toca direto do Drive. Sem
intermediário, sem servidor próprio, sem custo, sem loja de aplicativos.

Faz parte da "família Toto" de apps pessoais do usuário. Uso pessoal, sem
comercialização.

**Endereços**

| Item | Valor |
|---|---|
| App no ar | https://victorgraus.github.io/totomusic/ |
| Repositório | https://github.com/victorGraus/totomusic (público) |
| Conta GitHub | victorGraus |
| Pasta no Drive | ID `1zeAzIRyxSR6mSEtVMNUL6kaihWdpjTwx` |
| Projeto Google Cloud | `totomusic` |
| Hospedagem | GitHub Pages, branch `main`, pasta `/ (root)` |

---

## 2. Restrições que definiram o projeto

Foram elas que eliminaram os caminhos mais óbvios. Quem continuar o projeto
precisa conhecer todas, ou vai repetir os mesmos becos sem saída.

1. **Sem os US$ 99 da Apple.** Logo, nada de app nativo iOS na App Store.
   Resposta: PWA instalado por "Adicionar à Tela de Início".
2. **A Apple não permite instalar PWA por botão no iOS.** Não existe
   `beforeinstallprompt` no Safari. Em iPhone, o botão "Instalar" só pode abrir
   um passo a passo. No Android e no desktop ele instala de verdade.
3. **Em navegador que não é o Safari no iPhone** (Chrome iOS, navegador interno
   do Instagram/WhatsApp) não existe forma nenhuma de instalar. O app detecta e
   manda abrir no Safari.
4. **Páginas hospedadas pela Claude (artifacts) não servem.** A CSP delas
   bloqueia `fetch` para outros domínios e não permite service worker — o app
   não conseguiria nem listar nem tocar nada do Drive. Por isso GitHub Pages.
5. **Precisa ser HTTPS.** Service worker e instalação não funcionam em `file://`
   nem em HTTP.
6. **O Safari não toca OGG nem OPUS.** Formatos que funcionam: MP3, M4A/AAC,
   WAV, FLAC, ALAC.
7. **Arquivos de outro dono no Drive não podem ser movidos nem renomeados**,
   mesmo que a pasta onde estão esteja compartilhada como editor. Quem manda é a
   conta que criou o arquivo. Verificar sempre `capabilities.canEdit` e
   `capabilities.canMoveItemWithinDrive` antes de tentar.
8. **A API de busca da Apple (iTunes) tem limite de consultas.** Precisa de fila
   e de recuo em 403/429.
9. **O Google bloqueia a rede inteira por excesso de downloads.** Baixar muitos
   arquivos do Drive em sequência faz o Google responder 403 com uma página
   "your computer or network may be sending automated queries" — e o bloqueio
   vale para o IP, não para a conta nem para a chave. Sintoma enganoso: listar
   a pasta continua funcionando, mas tocar e baixar param. Teste decisivo:
   abrir o endereço do arquivo direto no navegador e **ler a página de erro**,
   em vez de confiar no `fetch`, que só devolve "Failed to fetch" porque a
   resposta de erro não traz CORS. Para confirmar que é a rede, basta testar
   pelos dados móveis: em outro IP funciona na hora. Por isso o app faz o
   mínimo de pedidos ao Drive: listar a pasta e tocar a música, nada além.
10. **`drive.google.com/uc?export=download` não serve mais arquivo anônimo.**
   Falha até para imagem pública. O endereço que funciona sem chave e sem CORS
   é `drive.google.com/thumbnail?id=<ID>&sz=w600`, mas só para imagens.

---

## 3. Como funciona, por dentro

### Arquivos do repositório

```
index.html              app inteiro: HTML, CSS e JS num arquivo só
sw.js                   service worker: cache do app e das músicas baixadas
manifest.webmanifest    faz o app instalar como aplicativo
icon-192.png
icon-512.png
apple-touch-icon.png    180x180, sem transparência (exigência do iOS)
README.md
CONTEXTO.md             este arquivo
```

### Acesso ao Drive

Modo escolhido: **pasta com link público + chave de API**. Foi preferido ao
OAuth porque não exige login e o fluxo de OAuth é problemático em PWA iOS em
modo standalone (popups).

- Listagem:
  `GET https://www.googleapis.com/drive/v3/files?q='<PASTA>' in parents and trashed=false&key=<CHAVE>&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=1000&orderBy=folder,name_natural`
  Recursivo até 4 níveis de subpasta.
- Stream e download:
  `GET https://www.googleapis.com/drive/v3/files/<ID>?alt=media&key=<CHAVE>`
  Aceita cabeçalho `Range`, então o seek funciona.
- A chave e o ID da pasta ficam em `localStorage`, só no aparelho. Nunca no
  repositório.

### Modelo de organização (regra de produto, não negociável)

**Álbum é a pasta do Drive. Só isso.** O app não agrupa por conta própria.

Isso foi testado do jeito errado uma vez: numa versão o app passou a usar o nome
de álbum detectado no catálogo da Apple no lugar da pasta. Resultado: as pastas
que o usuário tinha montado à mão deixaram de existir como álbum e as músicas
foram espalhadas em álbuns inventados. Foi revertido. **Não repetir.** Agrupar
automaticamente por artista, gênero ou álbum detectado só se o usuário pedir
explicitamente, e nunca substituindo a pasta.

### Navegação (v9)

Tela de **Início** no estilo Netflix, com faixas horizontais: saudação pela hora
do dia, "Continuar ouvindo" (últimas 20 tocadas, guardadas no aparelho),
"Lançamentos" (ordenado por `createdTime` do Drive), "Seus álbuns", "Ritmos",
"Suas playlists" e "Baixadas no aparelho". As abas são **Início · Álbuns ·
Ritmos · Offline · playlists**. Não existe mais a aba "Todas": com biblioteca
grande ela virava uma lista infinita. A busca continua varrendo tudo.

**Ritmos** são definidos pelo usuário, nunca detectados: ele escolhe o ritmo de
cada álbum (pasta) num menu com Funk, Trap, Rap, Sertanejo, Pagode, Samba, MPB,
Rock, Pop, Gospel, Eletrônica, Reggae, Anime, Clássica, Internacional, ou um
nome próprio. Fica em `localStorage`, mapeado por nome de pasta.

### Capas, em ordem de prioridade

1. Imagem na mesma pasta com o **mesmo nome do arquivo de música**
   (`Musica.mp3` + `Musica.jpg`). Comparação ignora maiúsculas e a extensão é
   opcional — a imagem é reconhecida pelo `mimeType`.
2. Imagem chamada `capa`, `cover`, `folder`, `front`, `album` ou `artwork` na
   pasta: vale para todas as músicas dela que não tenham capa própria.
3. Capa embutida no arquivo (tag ID3 APIC, lida dos primeiros 256 KB).
4. Capa oficial pelo catálogo da Apple (`itunes.apple.com/search`).

Tudo fica em cache (Cache Storage, chave `/__art/<idDaFaixa>-<idDaImagem>`), então
aparece offline e na tela de bloqueio. Imagens da pasta **não** passam pela fila
de limite — são arquivos do próprio usuário.

### Offline

- Botão ⇩ por música, ou "baixar tudo" no álbum/playlist.
- O áudio vai para o Cache Storage com a chave sintética `/__audio/<idDoArquivo>`
  (independente da chave de API, que pode mudar).
- O service worker intercepta as requisições de áudio do Drive, acha no cache e
  **responde 206 com Content-Range** quando o navegador pede `Range`. Sem isso o
  seek quebra no offline.

### Playlists

Criadas no app, guardadas em `localStorage`, **não alteram nada no Drive**. Uma
playlist pode misturar músicas de pastas diferentes. Dá para reordenar, remover,
renomear, excluir e baixar tudo.

### Nomes de arquivo

Nome cru vindo do YouTube é limpo **só para exibição** (o arquivo no Drive não é
tocado): tira `(MP3_160K)`, `(Official Video)`, `(Lyrics)`, `HD`, sufixo de canal
`| NERD HITS`; devolve a pontuação que virou `_` (`Don_t` → `Don't`,
`pilots_ Heathens` → `pilots: Heathens`, `Rag_n_Bone` → `Rag'n'Bone`). Depois
separa em artista e título pelo primeiro ` - `.

### Atualização do app

O service worker busca a página na rede antes do cache e, ao detectar versão
nova, recarrega sozinho. Há um número de versão visível em ⚙ para conferir qual
está rodando, e um botão "Procurar atualização do app".

Isso só passou a valer a partir da v2. Antes, o app instalado na tela de início
ficava preso na versão antiga: o service worker antigo entregava a cópia salva e
só depois baixava a nova, então era preciso **fechar o app de vez** (arrastar pra
cima no seletor de apps) e abrir de novo, às vezes duas vezes. Excluir e
readicionar o ícone resolve sempre, mas **apaga os dados do app** — chave de API,
playlists e músicas baixadas.

---

## 4. Passo a passo do que foi feito

1. Definido PWA + Drive com chave de API, depois de descartar app nativo e
   artifact hospedado pela Claude.
2. App escrito num arquivo só, com service worker, manifest e ícones gerados.
3. Testado em Chrome headless com a API do Drive simulada, antes de qualquer
   deploy.
4. Repositório `victorGraus/totomusic` criado pelo navegador, público (Pages em
   repositório privado é recurso pago).
5. GitHub conectado na conta Claude para permitir enviar os arquivos binários
   (os ícones PNG não dá para colar como texto no site do GitHub).
6. Arquivos enviados, GitHub Pages ligado na branch `main`, pasta raiz.
7. No Google Cloud: projeto `totomusic`, **Google Drive API** ativada, chave de
   API criada e restrita a **Sites → `victorgraus.github.io/*`** e a **somente a
   Google Drive API**. A restrição leva até uns 5 minutos para valer.
8. Pasta do Drive compartilhada como "qualquer pessoa com o link" (leitor).
9. Funcionalidades adicionadas, em ordem: playlists; capas (ID3 e internet);
   atualização automática; botão de instalar; capas pela própria pasta;
   navegação por álbuns em grade.
10. Tentativa de organizar a biblioteca dentro do Drive: **bloqueada**, os
    arquivos são de outra conta (ver restrição 7).
11. Tentativa de organizar automaticamente por artista e gênero: **revertida** a
    pedido do usuário (ver regra de produto).

---

## 5. Bugs reais encontrados e corrigidos

Vale conhecer, porque três deles não eram óbvios:

- **Capa sumia quando pedida duas vezes ao mesmo tempo.** A segunda chamada
  recebia nulo em vez de esperar o mesmo download. Corrigido com um mapa de
  promessas pendentes, em vez de marcar o resultado como nulo no início.
- **Leitura do Cache Storage travava sem prazo** e segurava a imagem para
  sempre. Agora a leitura tem prazo de 2,5 s e a escrita não bloqueia nada.
- **A página inteira deslizava para o lado no iPhone.** Nomes compridos de
  artista esticavam a coluna da grade além da largura da tela, e o iOS passava a
  permitir arrastar o documento. Corrigido com
  `grid-template-columns: repeat(2, minmax(0,1fr))`, `min-width:0` nos filhos e
  bloqueio de deslocamento horizontal na página e na lista.
- **Fila de capas segurava também as imagens da pasta**, que não têm limite
  nenhum. Separadas.
- **O app derrubou o próprio acesso ao Drive.** Para montar as capas de 181
  faixas ele baixava a imagem inteira da pasta por faixa e mais 256 KB de cada
  MP3 para ler a tag ID3, e cada sincronização recomeçava tudo — centenas de
  downloads em sequência, até o Google bloquear a rede (ver restrição 9). A
  capa da pasta passou a ser a miniatura pública, usada direto na tag `img`,
  sem download, e a leitura de ID3 foi removida.
- **O Safari não refaz requisição de mídia dentro do service worker**
  (`FetchEvent.respondWith received an error: TypeError: Load failed`). O
  worker só pode chamar `respondWith` para o que está mesmo em cache; tudo que
  vai à rede precisa passar sem interceptação.

---

## 6. Como continuar o projeto

Para alterar o app: editar `index.html` (ou `sw.js`), commitar e dar push na
branch `main`. O GitHub Pages republica em cerca de um minuto e o app instalado
se atualiza sozinho na próxima abertura. Subir também o número de versão exibido
em ⚙, para dar para conferir no celular qual versão está rodando.

Para adicionar música: jogar na pasta do Drive e tocar em ⟳ no app. Para capa:
imagem com o mesmo nome do arquivo, ou uma chamada `capa` na pasta.

---

## 7. Comando pronto para colar numa nova conversa

> Estou continuando um projeto meu chamado **TotoMusic**: um PWA pessoal, de uso
> familiar e sem fins comerciais, que toca as músicas de uma pasta do meu Google
> Drive. Já está no ar em https://victorgraus.github.io/totomusic/ e o código
> está em https://github.com/victorGraus/totomusic — repositório público, branch
> `main`, servido pelo GitHub Pages na raiz. São poucos arquivos: um
> `index.html` único com HTML, CSS e JS, mais `sw.js`, `manifest.webmanifest` e
> três ícones PNG.
>
> **Como funciona.** A pasta do Drive está compartilhada como "qualquer pessoa
> com o link — Leitor". O app lista a pasta pela Google Drive API com uma chave
> de API restrita ao domínio `victorgraus.github.io/*` e só à Drive API. A chave
> e o ID da pasta ficam no `localStorage` do aparelho, nunca no repositório.
> Toca com `files/<id>?alt=media&key=<chave>`, que aceita `Range`. Tem download
> para ouvir offline, guardado no Cache Storage, com o service worker
> respondendo 206 nas requisições de `Range`. A navegação tem uma tela de
> Início no estilo Netflix (faixas horizontais: continuar ouvindo, lançamentos,
> álbuns, ritmos, playlists, baixadas) e as abas Início · Álbuns · Ritmos ·
> Offline · playlists.
>
> **Regras do projeto que não podem ser quebradas:**
> 1. **Álbum é a pasta do Drive, e só.** Nunca agrupar automaticamente por
>    artista, gênero ou álbum detectado na internet. Já foi tentado e bagunçou
>    as pastas que eu tinha organizado à mão.
> 2. **Ritmos (funk, trap, rap…) são escolhidos por mim**, álbum por álbum, e
>    ficam salvos no aparelho. Nunca detectados automaticamente.
> 3. Capas, nesta ordem: imagem com o mesmo nome do arquivo de música na mesma
>    pasta; imagem chamada `capa`/`cover`/`folder`/`front` na pasta; por último
>    a capa oficial pelo catálogo da Apple. A imagem da pasta é exibida pela
>    **miniatura pública** `drive.google.com/thumbnail?id=<ID>&sz=w600`, usada
>    direto na tag `img` — nunca baixando o arquivo.
> 4. Playlists são criadas no app e guardadas no aparelho; nunca alteram o Drive.
> 5. Nome de arquivo vindo do YouTube é limpo só na exibição; o arquivo no Drive
>    nunca é renomeado nem movido.
> 6. Tem que continuar funcionando offline e instalado como app no iPhone.
>
> **Armadilhas já descobertas — não precisa redescobrir, e não vale a pena
> tentar de novo:**
> - **O Google bloqueia a rede inteira por excesso de downloads do Drive.**
>   Responde 403 com uma página "your computer or network may be sending
>   automated queries". O bloqueio é por IP, não por conta nem por chave.
>   Sintoma enganoso: listar a pasta continua funcionando, mas tocar e baixar
>   param. Foi exatamente isso que o app provocou quando buscava capas baixando
>   arquivo por arquivo. **Portanto: mantenha o mínimo de pedidos ao Drive —
>   listar a pasta e tocar a música, nada além.** Nada de ler tag ID3 baixando
>   pedaço de cada MP3, nada de baixar imagem de capa arquivo por arquivo.
> - **Para diagnosticar erro de rede com o Drive, abra o endereço do arquivo
>   direto no navegador e leia a página de erro.** O `fetch` só devolve "Failed
>   to fetch", porque a resposta de erro do Google não traz cabeçalho CORS. Para
>   saber se é bloqueio de rede, teste pelos dados móveis: em outro IP funciona
>   na hora.
> - **O Safari não refaz requisição de mídia dentro do service worker**
>   (`FetchEvent.respondWith received an error: TypeError: Load failed`). O
>   worker só pode chamar `respondWith` para o que está mesmo em cache; tudo que
>   vai à rede tem que passar sem interceptação.
> - **`drive.google.com/uc?export=download` não serve mais arquivo anônimo** —
>   falha até para imagem pública. Não insista nele.
> - **Compartilhar a pasta como Editor quebra o app**: arquivo compartilhado por
>   link como Editor não pode ser baixado sem login. Tem que ser Leitor.
> - A Apple não deixa instalar PWA por botão no iOS: só Safari → Compartilhar →
>   Adicionar à Tela de Início. Em Chrome iOS ou navegador do Instagram não tem
>   como instalar.
> - O Safari não toca OGG nem OPUS.
> - Arquivos de outro dono no Drive não podem ser movidos nem renomeados, mesmo
>   com a pasta como editor.
> - Páginas hospedadas pela Claude não servem para este app: a CSP delas bloqueia
>   requisições a outros domínios e service worker.
>
> **Como trabalhar:** antes de alterar qualquer coisa, leia o `index.html` atual
> do repositório. Depois de alterar, suba o número da versão que aparece na tela
> de configurações, para eu conferir no celular qual versão está rodando. Faça
> commit e push na `main`; o GitHub Pages republica em cerca de um minuto e o
> app instalado se atualiza sozinho na próxima abertura.
>
> **O que eu quero agora:** [escreva aqui o que você quer]
