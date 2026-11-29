# TotoMusic 🎵

PWA pessoal que faz stream das músicas guardadas numa pasta do seu Google Drive.
Sem App Store, sem conta de desenvolvedor, sem custo.

## Arquivos
- `index.html` — o app inteiro (player, biblioteca, busca, configurações)
- `sw.js` — service worker (abre offline + guarda músicas baixadas)
- `manifest.webmanifest` — faz o app instalar como aplicativo
- `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` — ícones

## Subindo no GitHub Pages
1. Crie um repositório (pode ser público; não tem nenhuma senha aqui dentro).
2. Suba estes arquivos na raiz do repositório.
3. Settings → Pages → Source: `Deploy from a branch`, branch `main`, pasta `/ (root)`.
4. Em ~1 minuto o endereço fica no ar: `https://SEU-USUARIO.github.io/SEU-REPO/`

Alternativa sem Git: https://app.netlify.com/drop — arraste a pasta e pronto.

## Configurando o Drive
1. Crie a pasta no Drive e coloque os áudios.
2. Botão direito na pasta → Compartilhar → Acesso geral → **Qualquer pessoa com o link** (Leitor).
3. Copie o ID da pasta da URL: `drive.google.com/drive/folders/<ID>`
4. Em https://console.cloud.google.com → novo projeto → APIs e Serviços → Biblioteca → ative a **Google Drive API** → Credenciais → Criar credenciais → **Chave de API**.
5. Na chave: Restrições de aplicativo → **Sites** → adicione o endereço do app. Restrições de API → só a Google Drive API.
6. Abra o app → ⚙ → cole o ID da pasta e a chave → Salvar.

## Instalando no iPhone
Abra o endereço no **Safari** → botão Compartilhar → **Adicionar à Tela de Início**.
Abra pelo ícone criado (não pelo Safari) para rodar em tela cheia com controles na tela de bloqueio.

## Observações
- Formatos que o iPhone toca: MP3, M4A/AAC, WAV, FLAC, ALAC. OGG e OPUS **não** funcionam no Safari.
- A chave e o ID ficam salvos só no aparelho (localStorage), não vão pro repositório.
- O botão ⇩ em cada música salva ela no aparelho para ouvir sem internet.
- **Álbuns:** cada subpasta do Drive vira um álbum, e só isso define o álbum — o app não inventa agrupamento. O chip "Álbuns" mostra a grade com as capas; tocando num álbum abre a página dele com a capa grande, a contagem de faixas e os botões de tocar, aleatório, salvar como playlist e baixar tudo.
- **Playlists:** o chip "+ Playlist" cria uma; depois use o ⋯ de qualquer música para adicioná-la. Uma playlist pode misturar músicas de pastas diferentes, e fica salva no aparelho (não altera nada no Drive).
- **Capas**, nesta ordem de prioridade:
  1. Imagem na mesma pasta com o **mesmo nome do arquivo de música** (`Musica.mp3` + `Musica.jpg`)
  2. Imagem chamada `capa`, `cover`, `folder` ou `front` na pasta — vale para todas as músicas dela
  3. Capa embutida no arquivo (tag ID3)
  4. Capa oficial pelo catálogo do iTunes
  Vale jpg, png, webp e heic. Depois de mexer nas imagens, toque em ⟳. Tudo fica em cache, então aparece offline e na tela de bloqueio.
- Cotas da Drive API no plano gratuito são altíssimas para uso pessoal.

## Instalar na TV LG (webOS)

O arquivo `dist/com.totomusic.app_1.0.0_all.ipk` é um app webOS que abre o
TotoMusic hospedado. Como ele só aponta para o endereço, **nunca precisa ser
reinstalado**: toda atualização do app chega sozinha.

1. Na TV: LG Content Store → procure **Developer Mode** → instale, abra e entre
   com uma conta de desenvolvedor LG (grátis em developer.lge.com). Ligue o
   **Dev Mode**; a TV reinicia e passa a mostrar o IP e a *passphrase*.
2. No PC, na mesma rede: instale o **webOS Dev Manager**
   (github.com/webosbrew/dev-manager-desktop) ou o CLI
   `npm i -g @webosose/ares-cli`.
3. Adicione a TV (IP + passphrase) e instale o `.ipk`.
4. O ícone aparece na barra de apps da TV.

O Dev Mode da LG expira em cerca de 50 horas; o próprio app Developer Mode tem
o botão de renovar. Para não expirar nunca, o caminho é o homebrew da webOS
(webosbrew.org), que depende do modelo da TV.
