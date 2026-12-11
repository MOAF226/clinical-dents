# Clinical Dents

Sistema de gestão do consultório Clinical Dents: app instalável no Windows, que funciona sem internet.

**Fase 1 (pronta):** pacientes com anamnese e alertas, agenda por dia e semana, backup automático criptografado.
**Fase 2 (pronta):** odontograma (permanente, decídua e mista, 5 faces), evolução clínica com finalização e adendo, anexos criptografados (radiografias, fotos, PDFs), tabela de procedimentos e preços.
**Fase 3 (pronta):** orçamentos a partir do odontograma (desconto, aprovação parcial, parcelas), recebimentos e despesas, resumo mensal e Carnê-Leão (planilha), PDFs de orçamento, recibo, receita (2 vias para antibiótico) e atestado.
**Fase 4 (pronta):** central de mensagens do WhatsApp com envio em 1 clique (confirmação de consulta, aniversário, retorno, parcela em atraso), modelos editáveis e histórico do que foi enviado. Sem API paga: abre o WhatsApp Web ou o aplicativo com o texto pronto.
**0.5.0:** aviso de mensagens pendentes (menu, barra e notificação do Windows); Equipe com outros dentistas (comissão ou aluguel de sala por turno/hora/mês), dentista em consultas, orçamentos, receitas e atestados, repasses no Financeiro e calculadora do preço da sala.

## Como rodar no Windows

1. Instale o [Node.js 22 LTS](https://nodejs.org) (marque a opção de instalar as ferramentas de compilação, se o instalador oferecer).
2. Abra o PowerShell nesta pasta e rode:

   ```
   npm install
   npm run dev
   ```

   O `npm install` baixa o Electron e prepara o banco de dados para ele (pode levar alguns minutos).
3. Para gerar o instalador (`dist\Clinical Dents Setup.exe`):

   ```
   npm run dist
   ```

## Onde ficam os dados

| O quê | Onde |
| --- | --- |
| Banco de dados (criptografado) | `%APPDATA%\Clinical Dents\dados\clinical-dents.db` |
| Anexos (criptografados) | `%APPDATA%\Clinical Dents\dados\anexos` |
| Backups automáticos | `Documentos\Clinical Dents\Backups` (anexos na subpasta `anexos`) |
| Cópia na nuvem | Pasta escolhida em Backup (OneDrive ou Google Drive) |

A senha criada no primeiro acesso criptografa o banco e todos os backups. **Sem ela não há como recuperar os dados.**

## Estrutura

- `src/main` – processo principal: banco SQLite criptografado (`db.ts`), consultas (`repo.ts`), backup (`backup.ts`).
- `src/preload` – ponte segura entre a tela e o banco.
- `src/renderer` – telas em React (agenda, pacientes, backup, configurações).
- `src/shared` – tipos e perguntas da anamnese.

## Regras do prontuário (LGPD e CFO)

- Pacientes nunca são apagados, só inativados (guarda mínima de 20 anos, Lei 13.787/2018).
- Evoluções finalizadas não podem ser alteradas nem apagadas (bloqueio no próprio banco); correções viram adendos. Cada uma tem uma assinatura (hash) conferida ao abrir.
- Consultas não são apagadas, só canceladas. Cada anamnese nova é uma versão; as anteriores ficam guardadas.
- Tudo que muda é registrado na tabela `auditoria`.
- O sistema se bloqueia após 15 minutos sem uso.
- Como o sistema não tem certificação SBIS/NGS2, documentos com valor legal devem ser impressos e assinados.

## Atualizar o app no consultório

O código fica em github.com/MOAF226/clinical-dents (privado). Para instalar a versão mais nova no PC, rode `scripts\atualizar.ps1` (botão direito › Executar com o PowerShell). Ele faz `git pull`, gera o instalador e instala por cima, sem mexer nos dados (que ficam em `%APPDATA%\Clinical Dents` e nos backups).

## 0.6.0: link público de agendamento

- `online/`: página pública + serviço (Cloudflare Workers + D1, plano grátis). Recebe do app só os horários
  ocupados (sem nomes) e guarda os pedidos até o app buscá-los; depois apaga.
- App: Configurações › Agendamento online (endereço, ativo/pausado, dias, antecedência). Sincroniza a cada 2 min.
  Pedidos chegam em Mensagens › Pedidos do site, com aviso no menu e notificação do Windows.
  "Aceitar e avisar" marca a avaliação (usa o paciente com o mesmo telefone ou cria um cadastro simples) e abre o WhatsApp.
- Publicar a página (uma vez), na pasta `online`:
  `npm install`, `npx wrangler login`, `npx wrangler d1 create clinical-dents-agenda` (copiar o id para wrangler.toml),
  `npx wrangler d1 execute clinical-dents-agenda --remote --file=schema.sql`, `npx wrangler deploy`.

## 0.6.1

- Pedido do site em horário livre entra direto na agenda (avaliação), com bolinha vermelha até ser aberto e etiqueta "site".
  Na consulta e em Mensagens › Pedidos do site há "Confirmar pelo WhatsApp" (modelo editável em Configurações).
  Só fica esperando decisão se o horário foi ocupado no consultório antes do pedido chegar.
- Importante: não abrir o Clinical Dents nem rodar o instalador de dentro do Claude Desktop. O Windows desvia os dados
  para a pasta do pacote do Claude (%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming). Use o atalho "Atualizar Clinical Dents".

## 0.7.0

- Documentos (receita, atestado, recibo, orçamento) no modelo "papel timbrado" do Figma: logo, Inter, azul #0F4C81, rodapé institucional. CRO-SP 42944.
- Visual do app no padrão do Figma (Inter, #0F4C81, #E3F2FD, logo no menu). Logo também na página de agendamento.
- Perfis: cada pessoa tem login (usuarios.json ao lado do banco guarda a chave do banco cifrada com a senha de cada um, scrypt + AES-GCM).
  Administrador e Desenvolvedor veem tudo e gerenciam Usuários; Secretária não vê prontuário clínico, equipe, configurações, backup nem Carnê-Leão.
  Banco antigo (uma senha só): na primeira entrada cria-se o primeiro login com a mesma senha. A auditoria registra o usuário.

## 0.8.0

- Rede do consultório (Configurações › Rede do consultório). O computador da recepção liga a "central": guarda o banco
  e atende os outros computadores pela rede local em HTTPS (porta 47321; descoberta automática por UDP 47322).
  O certificado é gerado na primeira vez (dados\central-certificado.json); o notebook confere o código de 6 dígitos
  mostrado na recepção e passa a aceitar só aquele certificado.
- No notebook (modo cliente) nada de paciente fica gravado: só dados\rede.json. Cada pessoa entra com o próprio login,
  as permissões são conferidas na central e a auditoria registra quem fez. Backup só na recepção.
- Com a central ligada, fechar a janela esconde o app perto do relógio (o banco continua aberto para o notebook) e o
  Clinical Dents abre sozinho quando o Windows liga. Na primeira vez o Firewall do Windows pede permissão: Permitir (redes privadas).

## 0.9.0

- Ajuda dentro do sistema (botão "?" no canto): assistente próprio, sem internet, que entende a pergunta do jeito que a
  pessoa escreve (src/renderer/src/lib/ajuda.ts: artigos com palavras-chave). Respeita o perfil (secretária não vê o que é clínico).
- Tour guiado animado (destaque, cursor que anda e clica, balão com progresso): visão geral, agendar, paciente, receita,
  mensagens, financeiro e backup. Passos de telas que o perfil não vê são pulados. Na primeira entrada a ajuda se apresenta.
- Janela "Novidades da versão" depois de cada atualização (src/shared/novidades.ts: a primeira entrada é a versão atual).

## 0.10.0

- Ícone e instalador com a logo (build/icon.ico, barra lateral do instalador). Instalador: Clinical-Dents-Setup-<versão>.exe.
- Atualização automática (electron-updater): confere ao abrir e a cada 4 horas em github.com/MOAF226/clinical-dents-atualizacoes
  (repositório público só com instaladores), baixa em segundo plano, aviso verde no menu para reiniciar e atualizar;
  se ninguém clicar, instala ao fechar. Configurações › Versão do sistema mostra a versão e "Procurar atualização agora".
- Publicar uma versão: suba "version" no package.json, adicione a entrada em src/shared/novidades.ts e rode
  scripts\publicar.ps1 no PC (precisa do GitHub CLI logado: winget install GitHub.cli ; gh auth login).

## 0.11.0: cards e link de confirmação no WhatsApp

- Cada mensagem (menos cobrança e "pedir outro horário") gera um card 1080 × 1350 no visual dos cards do Gerador de Posts
  (`src/main/cards.ts`) e copia para a área de transferência: na conversa, Ctrl+V e Enter.
- Confirmação de consulta e "agendado pelo site" levam um link `<página>/c/<código>` com Confirmar, Preciso remarcar e Cancelar.
  Sobe só o primeiro nome, dia, hora e dentista; o Worker apaga no dia seguinte ao da consulta. A resposta desce na sincronização
  (a cada 2 min): confirmar marca "confirmado", cancelar marca "cancelado", remarcar só avisa. Tabela local `convites`.
- Aba nova "Pós-consulta" em Mensagens (atendidos hoje e ontem).
- Worker: tabela `convites` (está no `schema.sql`; rodar o arquivo de novo com `--remote` é seguro) e `npx wrangler deploy`.
