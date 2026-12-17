# Send to Portfolio

App para cuidar do portfolio **artistgarcia.com** pelo computador (Windows) ou pelo celular (Android):
criar projetos, organizar imagens, recortar thumbnails, esconder projetos e publicar no GitHub com um botão.

Ele funciona no navegador e pode ser **instalado como app** (ícone na área de trabalho / tela inicial,
abre em janela própria). Não precisa de servidor: o app fala direto com o GitHub.

---

## O que ele faz

| Tela | Para quê |
|---|---|
| **Projetos** | Todas as thumbnails, na ordem do site. **Arraste** para mudar a ordem. O **olho** esconde ou mostra o projeto no site. Os números (01, 02…) são a posição no site; projetos ocultos ficam apagados e sem número. |
| **Editor do projeto** | Título (em inglês e, se quiser, em português), tipo (Concept Art, Ilustração ou os dois), subtítulo e o endereço da página. Lista de imagens: solte arquivos, arraste pela alça (⠿) para ordenar, escolha o tamanho de cada uma, crie seções como “Processo”. |
| **Recortar thumbnail** | Escolha qualquer imagem do projeto, arraste e dê zoom (rodinha do mouse, dois dedos ou o controle). Mostra ao lado como o card fica no site. O recorte é feito a partir do arquivo original, em 900×900. |
| **Pré-visualizar** | O site como vai ficar, com o CSS de verdade, **incluindo o que ainda não foi publicado**. Tamanhos de computador, tablet e celular; inglês e português. |
| **Publicar** | Mostra a lista do que mudou e envia tudo ao GitHub num único commit. O site se atualiza sozinho em 1 a 2 minutos (o GitHub Actions copia para a HostGator, como já acontecia). |

### Regras das imagens

- **A primeira imagem da lista é a principal** do projeto (a grande do topo).
- O que vem depois dela, até a primeira seção, é a galeria. Cada seção (ex.: “Processo”) agrupa as imagens abaixo dela.
- **Largura total**: a imagem ocupa a largura do projeto. **Caber na tela**: a imagem inteira cabe na altura da tela (bom para esboços altos).
- Ao publicar, o app prepara as imagens sozinho:
  - imagens comuns: até **2000 px** de largura, JPG;
  - imagem principal com mais de 2100 px: ganha também uma versão **HD de até 4000 px** (a que abre ao clicar no site);
  - thumbnail: **900×900**;
  - JPGs que já estão no tamanho certo (até 2000 px e 1,5 MB) vão como estão;
  - PNGs com transparência ganham fundo branco.
- Os arquivos vão para `images/<endereço-do-projeto>/`.

### Projetos ocultos

Um projeto oculto **continua guardado no GitHub**, só não aparece no site. Os dados ficam no arquivo
`.portfolio-studio/hidden-projects.json` do repositório, junto com a ordem completa (assim, ao mostrar de novo,
ele volta para o lugar onde estava).

Projetos incompletos (sem título, sem imagem ou sem thumbnail) não podem ir para o site. Ao publicar,
o app avisa e oferece **“Ocultar estes e publicar”**: eles ficam guardados como rascunho, e o resto é publicado.

---

## Instalar

Abra **https://artistgarcia.com/studio/** (veja “Onde ele está publicado” abaixo). Depois:

**Windows (Edge ou Chrome)**
1. Abra o endereço do app.
2. Clique no ícone de instalar na barra de endereço (⊕ ou um monitor com seta), ou menu ⋯ → *Aplicativos* → *Instalar este site como um aplicativo*.
3. Ele aparece no menu Iniciar e pode ser fixado na barra de tarefas.

**Android (Chrome)**
1. Abra o endereço do app.
2. Menu ⋮ → *Instalar app* (ou *Adicionar à tela inicial*).

### Conectar ao GitHub (uma vez em cada aparelho)

O app usa um **token de acesso** que só pode mexer no repositório do portfolio:

1. Entre em **github.com → Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. *Repository access*: **Only select repositories** → `Portfolio`.
3. *Permissions* → *Repository permissions* → **Contents: Read and write**.
4. Escolha a validade (por exemplo, 1 ano), gere e copie o token.
5. Cole no app, na tela “Conectar ao GitHub”.

O token fica salvo **só naquele aparelho** e só é enviado para `api.github.com`. Para trocar ou remover:
engrenagem ⚙ → *Desconectar este aparelho*. Se perder um aparelho, apague o token no GitHub.

---

## Onde ficam as coisas

| O quê | Onde |
|---|---|
| Projetos que aparecem no site | `js/projects.js` no repositório (o mesmo arquivo que o site já usa) |
| Projetos ocultos e a ordem completa | `.portfolio-studio/hidden-projects.json` no repositório |
| Imagens publicadas | `images/<projeto>/…` no repositório |
| Trabalho ainda não publicado (imagens novas, edições) | No próprio aparelho (IndexedDB do navegador). Fecha e abre o app sem perder nada. |

Cada aparelho tem seu próprio rascunho. Se você publicar no computador, o celular percebe na próxima
vez que abrir o app e carrega a versão nova. Se os dois tiverem alterações e o site mudou no meio do caminho,
o app avisa antes de substituir.

> **Atenção, primeiro Publicar:** o app reescreve o `js/projects.js` no formato dele (mesmos dados,
> só muda a formatação). O comentário de instruções do topo é mantido.
> Depois disso, as próximas publicações só mudam o que você mexeu.

---

## Modo demonstração (para testar sem mexer no site)

Abra o app com `?demo` no endereço. Ele usa uma cópia local do site e **nada vai para o GitHub**.
`?demo&reset` começa a demonstração do zero.

Para rodar no próprio computador:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File serve.ps1 -Port 8090 -SiteRoot D:\Arquivos\Site-Portfolio
```

Depois abra `http://localhost:8090/?demo`.

---

## Onde ele está publicado

O app fica em **https://artistgarcia.com/studio/**, na pasta `studio/` do repositório do site.
O deploy que já existe (GitHub Actions → FTP da HostGator) publica junto com o site.
O arquivo `.portfolio-studio/hidden-projects.json` e este README **não** vão para a HostGator
(estão na lista `exclude` do `.github/workflows/deploy.yml`).

Para mudar o app: edite a pasta de desenvolvimento (`Aplicativo-SendtoPortfolio`), teste com `?demo`
e copie os arquivos para `studio/` no repositório do site.

### Senha na pasta /studio (opcional, feita no cPanel)

Hoje o app fica aberto: quem abrir o endereço vê só a tela de conectar e, sem um token seu, não acessa nada.
Se um dia quiser uma senha antes até dessa tela, ela é pedida pelo próprio servidor da HostGator e
fica guardada só lá, nunca no GitHub.

1. Entre no **cPanel** da HostGator → **Privacidade de diretório** (*Directory Privacy*, na seção Arquivos).
2. Abra `public_html` e clique em **Editar** ao lado da pasta **studio**.
3. Marque **Proteger este diretório por senha**, dê um nome (ex.: `Send to Portfolio`) e clique em **Salvar**.
4. Volte e, em **Criar usuário**, escolha um usuário e uma senha → **Salvar**.

Pronto: ao abrir `artistgarcia.com/studio`, o navegador pede usuário e senha (o Chrome pode guardá-los).
Depois disso, o app ainda pede o token do GitHub, uma vez em cada aparelho. São duas travas.

O cPanel grava a proteção num arquivo `.htaccess` dentro de `public_html/studio`. O deploy está
configurado para nunca enviar um `studio/.htaccess`, então essa proteção não é apagada nas próximas publicações.

> **Bom saber:** o repositório do site no GitHub é **público**. Projetos ocultos não aparecem no site,
> mas os dados e as imagens deles podem ser vistos por quem procurar no GitHub. Se quiser que fiquem
> realmente privados, torne o repositório privado (GitHub → Settings → *Change visibility*):
> o deploy e o app continuam funcionando igual.

### Modo demonstração no endereço publicado

`artistgarcia.com/studio/?demo` abre o app com os projetos do site de verdade, mas tudo que você fizer
fica só no aparelho: nada vai para o GitHub. Bom para experimentar no celular.

---

## Limites desta versão

- **Vídeos**: o app mostra e reordena os vídeos que já estão nos projetos, mas ainda não envia vídeos novos.
- **Imagens de projetos ocultos** continuam no servidor do site (só não são linkadas). Excluir o projeto
  no app apaga os arquivos dele do repositório no próximo Publicar.
- Imagens muito grandes podem demorar para preparar no celular; o computador é mais rápido para lotes grandes.

---

## Arquivos do app

| Arquivo | O que faz |
|---|---|
| `index.html`, `manifest.webmanifest`, `sw.js`, `icons/` | A casca do app instalável (funciona offline) |
| `js/app.js` | Telas, estado e o fluxo de publicar |
| `js/repo.js` | Conversa com a API do GitHub (um commit por publicação) |
| `js/format.js` | Lê e escreve o `projects.js` do site sem executar código |
| `js/model.js` | Converte entre o formato do site e o do editor; validações |
| `js/images.js` | Redimensiona e recorta imagens no próprio aparelho |
| `js/cropper.js` | Tela de recorte da thumbnail |
| `js/preview.js` | Monta a pré-visualização do site |
| `js/sortable.js` | Arrastar para reordenar (mouse e toque) |
| `js/db.js` | Armazenamento local (IndexedDB) |
| `js/mock-repo.js` | Repositório de mentira do modo demonstração |
| `serve.ps1` | Servidor local simples para testar |
