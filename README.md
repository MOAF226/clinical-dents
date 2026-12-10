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
