// Base de ajuda do assistente (funciona sem internet) e roteiros do tour guiado.

import type { Tela } from '../App'

/** Elemento da tela: um seletor CSS e, se preciso, um texto que ele contém. */
export interface Alvo {
  sel: string
  texto?: string
}

export interface PassoTour {
  /** Vai para esta tela antes do passo. */
  tela?: Tela['nome']
  /** Clica aqui antes (navegação segura: menu, aba, linha da lista). */
  antes?: Alvo
  /** O que fica destacado. Sem alvo, o balão aparece no meio da tela. */
  alvo?: Alvo
  titulo: string
  texto: string
}

export interface Tour {
  id: string
  titulo: string
  passos: PassoTour[]
}

const menu = (texto: string): Alvo => ({ sel: '.lateral .item', texto })
const botao = (texto: string): Alvo => ({ sel: 'button', texto })
const aba = (texto: string): Alvo => ({ sel: '.abas button', texto })
const PRIMEIRO_PACIENTE: Alvo = { sel: '.tabela tbody tr.clicavel' }

export const TOURS: Record<string, Tour> = {
  geral: {
    id: 'geral',
    titulo: 'Conhecendo o sistema',
    passos: [
      {
        titulo: 'Bem-vindo ao Clinical Dents 👋',
        texto: 'Em um minuto eu te mostro onde fica cada coisa. Use "Próximo" para seguir, ou "Sair" quando quiser.'
      },
      { tela: 'agenda', alvo: menu('Agenda'), titulo: 'Agenda', texto: 'As consultas do dia e da semana. É a primeira tela ao entrar.' },
      { alvo: menu('Pacientes'), titulo: 'Pacientes', texto: 'Cadastro, anamnese, odontograma, orçamentos, receitas e tudo do prontuário.' },
      {
        alvo: menu('Mensagens'),
        titulo: 'Mensagens',
        texto: 'Confirmações, aniversários, retornos, cobranças e os agendamentos do site. O número vermelho mostra o que falta enviar.'
      },
      { alvo: menu('Financeiro'), titulo: 'Financeiro', texto: 'O que entrou, o que falta receber, despesas e a planilha do Carnê-Leão.' },
      { alvo: menu('Equipe'), titulo: 'Equipe', texto: 'Os dentistas do consultório, a cor de cada um na agenda e como é o acerto com cada um.' },
      { alvo: menu('Backup'), titulo: 'Backup', texto: 'Cópias de segurança. O sistema faz sozinho todo dia, mas aqui dá para fazer na hora.' },
      { alvo: menu('Usuários'), titulo: 'Usuários', texto: 'Quem pode entrar no sistema e o que cada um vê (administrador, secretária).' },
      { alvo: menu('Configurações'), titulo: 'Configurações', texto: 'Dados do consultório, horários, modelos de mensagem, link de agendamento e preços.' },
      { alvo: { sel: '.usuario-atual' }, titulo: 'Sua senha', texto: 'Clique no seu nome para trocar a sua senha.' },
      {
        alvo: menu('Sair'),
        titulo: 'Sair ou bloquear',
        texto: 'Ao sair do computador, clique aqui. Depois de 15 minutos parado, o sistema se bloqueia sozinho para proteger o prontuário.'
      },
      {
        alvo: { sel: '.ajuda-botao' },
        titulo: 'Ficou com dúvida?',
        texto: 'É só clicar aqui e perguntar. Eu também mostro na tela como fazer cada coisa.'
      }
    ]
  },
  agendar: {
    id: 'agendar',
    titulo: 'Agendar uma consulta',
    passos: [
      { tela: 'agenda', alvo: botao('+ Agendar'), titulo: 'Novo agendamento', texto: 'Clique em "+ Agendar" para marcar uma consulta. Também dá para clicar direto num horário vazio da agenda.' },
      { alvo: { sel: '.agenda' }, titulo: 'Horários', texto: 'Clique num horário livre para agendar ali, ou numa consulta para abrir, confirmar, remarcar ou cancelar.' },
      { alvo: { sel: '.btn-grupo', texto: 'Semana' }, titulo: 'Dia ou semana', texto: 'Escolha ver um dia só ou a semana inteira.' },
      { alvo: { sel: '.btn-grupo', texto: 'Hoje' }, titulo: 'Andar pelos dias', texto: 'As setas passam para o dia (ou semana) anterior e o próximo. "Hoje" volta para hoje.' },
      {
        titulo: 'Bolinha vermelha',
        texto: 'Consulta com bolinha vermelha e a etiqueta "site" foi marcada pelo próprio paciente no link de agendamento. Abra e clique em "Confirmar pelo WhatsApp".'
      }
    ]
  },
  paciente: {
    id: 'paciente',
    titulo: 'Cadastro e prontuário do paciente',
    passos: [
      { tela: 'pacientes', alvo: { sel: '.cabecalho input' }, titulo: 'Buscar', texto: 'Digite parte do nome, o CPF ou o telefone para achar o paciente.' },
      { alvo: botao('+ Novo paciente'), titulo: 'Novo paciente', texto: 'Aqui você cadastra um paciente novo. Só o nome é obrigatório; o resto pode vir depois.' },
      { alvo: PRIMEIRO_PACIENTE, titulo: 'Abrir a ficha', texto: 'Clique no paciente para abrir a ficha. Vou abrir este para você ver.' },
      { antes: PRIMEIRO_PACIENTE, alvo: { sel: '.abas' }, titulo: 'A ficha', texto: 'Cada aba é uma parte do prontuário. Vamos ver as principais.' },
      { alvo: aba('Anamnese'), titulo: 'Anamnese', texto: 'Perguntas de saúde. Alergias e doenças importantes aparecem em vermelho no topo da ficha.' },
      { alvo: aba('Odontograma'), titulo: 'Odontograma', texto: 'Clique nas faces do dente para marcar o que tem e o que precisa tratar.' },
      { alvo: aba('Evolução'), titulo: 'Evolução', texto: 'O que foi feito em cada consulta. Depois de finalizada, não muda mais; para corrigir, faça um adendo.' },
      { alvo: aba('Orçamentos'), titulo: 'Orçamentos e pagamentos', texto: 'Monte o orçamento a partir do odontograma, aprove e lance as parcelas e os pagamentos.' },
      { alvo: aba('Receitas'), titulo: 'Receitas e atestados', texto: 'Emita receita e atestado já no papel timbrado, com seu CRO. É só imprimir e assinar.' },
      { alvo: aba('Anexos'), titulo: 'Anexos', texto: 'Radiografias, fotos e exames. Ficam guardados cifrados, só abrem com login.' }
    ]
  },
  receita: {
    id: 'receita',
    titulo: 'Emitir receita ou atestado',
    passos: [
      { tela: 'pacientes', alvo: PRIMEIRO_PACIENTE, titulo: 'Escolha o paciente', texto: 'Primeiro abra a ficha do paciente. Vou abrir este como exemplo.' },
      { antes: PRIMEIRO_PACIENTE, alvo: aba('Receitas'), titulo: 'Receitas e atestados', texto: 'Clique nesta aba.' },
      { antes: aba('Receitas'), alvo: botao('+ Receita'), titulo: 'Receita', texto: 'Escolha um modelo pronto ou "Medicamento em branco", confira dose e quantidade e clique em "Emitir e imprimir".' },
      { alvo: botao('+ Atestado'), titulo: 'Atestado', texto: 'Atestado de comparecimento (com horário) ou de afastamento (com dias).' },
      { titulo: 'Pronto', texto: 'O PDF abre já no papel timbrado com o seu CRO. Imprima e assine. Cada documento emitido fica guardado na ficha.' }
    ]
  },
  mensagens: {
    id: 'mensagens',
    titulo: 'Mensagens no WhatsApp',
    passos: [
      { tela: 'mensagens', alvo: { sel: '.abas' }, titulo: 'Tipos de mensagem', texto: 'Cada aba é uma lista do que enviar hoje: pedidos do site, confirmações, pós-consulta, aniversários, retornos e cobranças.' },
      { alvo: aba('Confirma'), titulo: 'Confirmação', texto: 'As consultas do próximo dia. Clique para abrir o WhatsApp com a mensagem já escrita e o card copiado: aperte Ctrl+V para colar a imagem e depois Enter. O paciente confirma, remarca ou cancela pelo link, e a agenda se atualiza sozinha.' },
      { alvo: aba('Pedidos do site'), titulo: 'Pedidos do site', texto: 'Quem marcou pelo link. Os que caíram em horário livre já estão na agenda; falta só mandar a confirmação.' },
      { titulo: 'Os textos', texto: 'Os modelos das mensagens podem ser mudados em Configurações › Mensagens.' }
    ]
  },
  financeiro: {
    id: 'financeiro',
    titulo: 'Financeiro',
    passos: [
      { tela: 'financeiro', alvo: { sel: '.indicadores' }, titulo: 'Resumo do mês', texto: 'Quanto entrou, quanto falta receber, despesas e o que está em atraso.' },
      { alvo: botao('+ Recebimento'), titulo: 'Recebimento', texto: 'Lance um pagamento avulso. Os de tratamento vêm do orçamento aprovado na ficha do paciente.' },
      { alvo: botao('+ Despesa'), titulo: 'Despesa', texto: 'Aluguel, material, laboratório. Marque "dedutível" para entrar no livro-caixa.' },
      { alvo: aba('Em atraso'), titulo: 'Em atraso', texto: 'Parcelas vencidas. Dá para cobrar pelo WhatsApp em Mensagens › Cobranças.' },
      { alvo: aba('Carnê-Leão'), titulo: 'Carnê-Leão', texto: 'Os rendimentos do mês com CPF de quem pagou, prontos para lançar no Carnê-Leão. Exporta para Excel.' }
    ]
  },
  backup: {
    id: 'backup',
    titulo: 'Backup',
    passos: [
      { tela: 'backup', alvo: botao('Fazer backup agora'), titulo: 'Backup na hora', texto: 'O sistema já faz sozinho, mas antes de mexer em algo importante, clique aqui.' },
      { alvo: botao('Abrir pasta'), titulo: 'Onde ficam', texto: 'Os arquivos ficam em Documentos › Clinical Dents › Backups. Uma vez por semana, copie para um pendrive ou HD externo.' }
    ]
  }
}

export interface Artigo {
  id: string
  pergunta: string
  resposta: string
  palavras: string[]
  tour?: string
  /** Só administrador e desenvolvedor. */
  gestor?: boolean
}

export const ARTIGOS: Artigo[] = [
  {
    id: 'agendar',
    pergunta: 'Como agendar uma consulta?',
    resposta:
      'Na Agenda, clique num horário vazio ou em "+ Agendar". Escolha o paciente (ou digite o nome de alguém novo), o dentista, o tipo e a duração, e clique em Salvar.',
    palavras: ['agendar', 'marcar', 'consulta', 'horario', 'agenda', 'novo agendamento', 'encaixe'],
    tour: 'agendar'
  },
  {
    id: 'remarcar',
    pergunta: 'Como remarcar ou cancelar uma consulta?',
    resposta:
      'Clique na consulta na Agenda. Para remarcar, mude a data ou o início e salve. Para cancelar, mude a Situação para "cancelado". A consulta some da agenda, mas continua no histórico do paciente.',
    palavras: ['remarcar', 'cancelar', 'desmarcar', 'mudar horario', 'faltou', 'falta', 'trocar data', 'situacao'],
    tour: 'agendar'
  },
  {
    id: 'bloquear-horario',
    pergunta: 'Como bloquear um horário (almoço, folga)?',
    resposta:
      'Clique em "+ Agendar" e, em Tipo, escolha "Bloqueio". Dê um nome (ex.: Almoço) e a duração. Esse horário fica cinza e não aparece no link de agendamento.',
    palavras: ['bloquear', 'bloqueio', 'almoco', 'folga', 'feriado', 'fechar horario', 'ferias'],
    tour: 'agendar'
  },
  {
    id: 'site',
    pergunta: 'O que é a bolinha vermelha na agenda?',
    resposta:
      'É uma consulta que o próprio paciente marcou pelo link de agendamento. Abra a consulta e clique em "Confirmar pelo WhatsApp" para avisar que está tudo certo. A bolinha some quando você abre.',
    palavras: ['bolinha', 'vermelha', 'site', 'link', 'online', 'paciente marcou', 'pedido'],
    tour: 'agendar'
  },
  {
    id: 'link',
    pergunta: 'Onde está o link para o paciente agendar sozinho?',
    resposta:
      'Em Configurações › Agendamento online. Ali tem "Copiar link" para mandar no WhatsApp ou colocar no Instagram. Lá também dá para pausar a página e escolher quantos dias mostrar.',
    palavras: ['link', 'agendamento online', 'pagina', 'instagram', 'copiar link', 'site', 'pausar'],
    gestor: true
  },
  {
    id: 'novo-paciente',
    pergunta: 'Como cadastrar um paciente?',
    resposta:
      'Em Pacientes, clique em "+ Novo paciente". Só o nome é obrigatório. Preencha o WhatsApp para ele receber confirmações, e o responsável se for menor de idade.',
    palavras: ['cadastrar', 'paciente', 'novo paciente', 'cadastro', 'ficha', 'registrar'],
    tour: 'paciente'
  },
  {
    id: 'achar-paciente',
    pergunta: 'Como achar um paciente?',
    resposta: 'Em Pacientes, digite parte do nome, o CPF ou o telefone na busca. Para ver os inativos, marque "Mostrar inativos".',
    palavras: ['achar', 'buscar', 'procurar', 'encontrar', 'pesquisar', 'inativo'],
    tour: 'paciente'
  },
  {
    id: 'anamnese',
    pergunta: 'Como preencher a anamnese?',
    resposta:
      'Abra a ficha do paciente e clique na aba Anamnese. Responda as perguntas e salve. Alergias e doenças importantes aparecem em vermelho no topo da ficha, e a receita avisa se o paciente é alérgico a penicilina.',
    palavras: ['anamnese', 'alergia', 'saude', 'doenca', 'questionario', 'historico medico'],
    tour: 'paciente'
  },
  {
    id: 'odontograma',
    pergunta: 'Como usar o odontograma?',
    resposta:
      'Na ficha do paciente, aba Odontograma. Clique nas faces do dente (ou no número, para o dente inteiro), escolha o procedimento ou a condição e "Adicionar aos selecionados". O que ficar "a tratar" vira orçamento.',
    palavras: ['odontograma', 'dente', 'face', 'marcar dente', 'carie', 'restauracao', 'procedimento'],
    tour: 'paciente',
    gestor: true
  },
  {
    id: 'evolucao',
    pergunta: 'Como registrar o que foi feito na consulta?',
    resposta:
      'Na ficha, aba Evolução. Escreva o que foi feito (dá para inserir os procedimentos realizados hoje) e clique em Finalizar. Depois de finalizada não muda mais; para corrigir, use Adendo.',
    palavras: ['evolucao', 'prontuario', 'registrar', 'anotar', 'consulta feita', 'adendo', 'corrigir'],
    tour: 'paciente',
    gestor: true
  },
  {
    id: 'receita',
    pergunta: 'Como fazer uma receita?',
    resposta:
      'Na ficha do paciente, aba "Receitas e atestados", clique em "+ Receita". Escolha um modelo ou "Medicamento em branco", confira dose e quantidade e clique em "Emitir e imprimir". Antibiótico já sai em 2 vias.',
    palavras: ['receita', 'receituario', 'medicamento', 'remedio', 'antibiotico', 'prescrever', 'prescricao'],
    tour: 'receita',
    gestor: true
  },
  {
    id: 'atestado',
    pergunta: 'Como fazer um atestado?',
    resposta:
      'Na ficha do paciente, aba "Receitas e atestados", clique em "+ Atestado". Escolha comparecimento (com o horário) ou afastamento (com os dias) e clique em "Emitir e imprimir".',
    palavras: ['atestado', 'comparecimento', 'afastamento', 'declaracao', 'trabalho', 'escola'],
    tour: 'receita',
    gestor: true
  },
  {
    id: 'orcamento',
    pergunta: 'Como fazer um orçamento?',
    resposta:
      'Marque no odontograma o que precisa tratar. Depois, na aba "Orçamentos e pagamentos", clique em "+ Novo orçamento": os itens já vêm com os preços. Dê desconto se quiser, salve e use "Aprovar…" quando o paciente aceitar.',
    palavras: ['orcamento', 'preco', 'valor', 'tratamento', 'aprovar', 'desconto', 'parcelar'],
    tour: 'paciente'
  },
  {
    id: 'pagamento',
    pergunta: 'Como lançar um pagamento do paciente?',
    resposta:
      'Ao aprovar o orçamento, as parcelas são criadas. Quando o paciente pagar, clique em "Receber" na parcela. Para algo fora do orçamento, use "+ Lançar pagamento avulso" ou "+ Recebimento" no Financeiro.',
    palavras: ['pagamento', 'pagar', 'receber', 'parcela', 'recebimento', 'dinheiro', 'pix', 'cartao'],
    tour: 'financeiro'
  },
  {
    id: 'recibo',
    pergunta: 'Como emitir um recibo?',
    resposta: 'Depois de clicar em "Receber" numa parcela, aparece o botão do recibo em PDF (2 vias), no papel timbrado. Também dá para salvar o PDF.',
    palavras: ['recibo', 'comprovante', 'nota', 'pdf'],
    tour: 'financeiro'
  },
  {
    id: 'resumo-mes',
    pergunta: 'Quanto entrou no mês?',
    resposta:
      'No Financeiro, os quadros do alto mostram o que foi recebido no mês, o que falta receber, as despesas, o resultado e o que está em atraso. Use as setas para ver outros meses.',
    palavras: ['quanto recebi', 'recebi', 'entrou', 'faturamento', 'faturei', 'ganhei', 'resumo', 'resultado', 'lucro', 'caixa'],
    tour: 'financeiro'
  },
  {
    id: 'despesa',
    pergunta: 'Como lançar uma despesa?',
    resposta: 'No Financeiro, clique em "+ Despesa". Marque "dedutível" nas que entram no livro-caixa (aluguel, material, laboratório).',
    palavras: ['despesa', 'gasto', 'conta', 'aluguel', 'material', 'livro caixa', 'dedutivel'],
    tour: 'financeiro'
  },
  {
    id: 'carne',
    pergunta: 'Como fazer o Carnê-Leão?',
    resposta:
      'No Financeiro, aba Carnê-Leão. Ela mostra o que entrou no mês com o CPF de quem pagou (o responsável, no caso de menor). Exporte para Excel e lance no site da Receita.',
    palavras: ['carne', 'leao', 'imposto', 'receita federal', 'declarar', 'ir', 'contador'],
    tour: 'financeiro',
    gestor: true
  },
  {
    id: 'confirmar',
    pergunta: 'Como confirmar as consultas pelo WhatsApp?',
    resposta:
      'Em Mensagens, aba Confirmação, aparecem as consultas do próximo dia de atendimento. Clique em cada uma: o WhatsApp abre com a mensagem pronta e o card já fica copiado. Aperte Ctrl+V para colar o card e depois Enter. A mensagem leva um link onde o paciente confirma, remarca ou cancela; a resposta chega sozinha na agenda em até 2 minutos.',
    palavras: ['confirmar', 'confirmacao', 'whatsapp', 'zap', 'lembrete', 'avisar', 'mensagem', 'card', 'imagem', 'link', 'remarcar', 'cancelar'],
    tour: 'mensagens'
  },
  {
    id: 'aniversario',
    pergunta: 'Como mandar parabéns aos aniversariantes?',
    resposta: 'Em Mensagens, aba Aniversário. Clique em cada pessoa para abrir o WhatsApp com a mensagem pronta.',
    palavras: ['aniversario', 'parabens', 'aniversariante'],
    tour: 'mensagens'
  },
  {
    id: 'modelos',
    pergunta: 'Como mudar o texto das mensagens?',
    resposta: 'Em Configurações, na parte de mensagens, edite cada modelo. Use os campos como {nome} e {data}, que o sistema troca pelos dados do paciente.',
    palavras: ['texto', 'modelo', 'mudar mensagem', 'editar mensagem', 'escrever'],
    gestor: true
  },
  {
    id: 'whatsapp-nao-abre',
    pergunta: 'O WhatsApp não abre. E agora?',
    resposta:
      'Em Configurações, troque entre "WhatsApp Web" (abre no navegador) e "aplicativo do WhatsApp". Se usar o Web, deixe o WhatsApp Web logado no navegador do computador.',
    palavras: ['whatsapp nao abre', 'nao abre', 'erro whatsapp', 'whatsapp web', 'aplicativo'],
    gestor: true
  },
  {
    id: 'backup',
    pergunta: 'Os dados estão seguros? Como faço backup?',
    resposta:
      'O sistema faz backup sozinho ao abrir, a cada 24 horas e ao fechar, em Documentos › Clinical Dents › Backups. Em Backup você pode fazer um na hora e escolher uma pasta do OneDrive ou Google Drive. Uma vez por semana, copie para um pendrive.',
    palavras: ['backup', 'copia', 'seguranca', 'perder dados', 'salvar', 'pendrive', 'onedrive', 'restaurar'],
    tour: 'backup',
    gestor: true
  },
  {
    id: 'senha',
    pergunta: 'Como troco a minha senha?',
    resposta: 'Clique no seu nome, embaixo no menu à esquerda, digite a senha atual e a nova. Se esqueceu a senha, peça para o administrador definir uma nova em Usuários.',
    palavras: ['senha', 'trocar senha', 'esqueci', 'mudar senha', 'login'],
    tour: 'geral'
  },
  {
    id: 'usuarios',
    pergunta: 'Como criar o login da secretária?',
    resposta:
      'Em Usuários, clique em "+ Novo usuário", escolha o perfil Secretária e uma senha provisória. A secretária vê agenda, pacientes, mensagens e pagamentos, mas não o prontuário clínico nem as configurações.',
    palavras: ['usuario', 'secretaria', 'cadastrar secretaria', 'login', 'acesso', 'perfil', 'permissao', 'criar login', 'novo usuario'],
    gestor: true
  },
  {
    id: 'bloqueio',
    pergunta: 'Por que o sistema bloqueou sozinho?',
    resposta: 'Depois de 15 minutos sem uso o sistema se bloqueia para proteger os dados dos pacientes (LGPD). É só entrar de novo com a sua senha.',
    palavras: ['bloqueou', 'bloqueio', 'saiu sozinho', 'pediu senha', 'travou', '15 minutos'],
    tour: 'geral'
  },
  {
    id: 'dentistas',
    pergunta: 'Como cadastrar outro dentista?',
    resposta:
      'Em Equipe, clique em "+ Dentista". Informe o CRO, a cor na agenda e o acordo (porcentagem ou aluguel da sala). Os repasses aparecem no Financeiro.',
    palavras: ['dentista', 'equipe', 'profissional', 'parceiro', 'repasse', 'comissao', 'aluguel sala'],
    gestor: true
  },
  {
    id: 'precos',
    pergunta: 'Como mudar os preços dos procedimentos?',
    resposta: 'Em Configurações, na tabela "Procedimentos e preços". As mudanças salvam na hora e passam a valer nos próximos orçamentos.',
    palavras: ['preco', 'tabela', 'procedimentos', 'valor', 'mudar preco'],
    gestor: true
  },
  {
    id: 'notebook',
    pergunta: 'Como usar no notebook com os mesmos dados?',
    resposta:
      'No computador da recepção, ligue a central em Configurações › Rede do consultório. No notebook, escolha "Usar os dados do computador da recepção" e digite o código de 6 dígitos que aparece na recepção. A recepção precisa estar ligada.',
    palavras: ['notebook', 'outro computador', 'rede', 'central', 'recepcao', 'dois computadores', 'conectar'],
    gestor: true
  },
  {
    id: 'anexos',
    pergunta: 'Como guardar radiografias e fotos?',
    resposta: 'Na ficha do paciente, aba Anexos, clique em "+ Adicionar arquivos". Os arquivos ficam guardados cifrados e só abrem com login.',
    palavras: ['anexo', 'radiografia', 'raio x', 'foto', 'exame', 'arquivo', 'imagem', 'pdf'],
    tour: 'paciente',
    gestor: true
  },
  {
    id: 'tour',
    pergunta: 'Me mostra o sistema todo',
    resposta: 'Claro! Vou te levar por cada parte do sistema.',
    palavras: ['tour', 'mostrar', 'tutorial', 'como funciona', 'comecar', 'ajuda', 'aprender', 'tudo', 'sistema', 'conhecer', 'explicar'],
    tour: 'geral'
  }
]

/** Sem acento, minúsculo, só letras e números. */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const VAZIAS = new Set(
  'a o as os de da do das dos e em no na nos nas um uma uns umas para pra por com como que qual quais onde eu meu minha voce faz fazer faco consigo posso tem ter ser esta isso isto e o ai la aqui sobre quero preciso queria gostaria me se ja nao sim mais'.split(
    ' '
  )
)

/** Corta terminações comuns para "agendar", "agendamento" e "agendei" baterem. */
function raiz(p: string): string {
  return p.replace(/(amentos|imentos|amento|imento|acoes|coes|cao|ando|endo|indo|ados|idas|ado|ida|ar|er|ir|ei|ou|as|es|os|s)$/, '').slice(0, 7)
}

function termos(s: string): string[] {
  return normalizar(s)
    .split(' ')
    .filter((p) => p.length > 1 && !VAZIAS.has(p))
    .map(raiz)
    .filter((p) => p.length > 1)
}

/** As respostas que mais combinam com a pergunta, da melhor para a pior. */
export function buscarArtigos(pergunta: string, gestor: boolean): Artigo[] {
  const t = new Set(termos(pergunta))
  const frase = normalizar(pergunta)
  if (t.size === 0) return []
  return ARTIGOS.filter((a) => gestor || !a.gestor)
    .map((a) => {
      let nota = 0
      for (const p of a.palavras) {
        const np = normalizar(p)
        if (np.includes(' ') && frase.includes(np)) nota += 4
        const tp = termos(p)
        if (tp.length && tp.every((x) => t.has(x))) nota += 2 + tp.length
      }
      for (const x of termos(a.pergunta)) if (t.has(x)) nota += 1
      return { a, nota }
    })
    .filter((r) => r.nota >= 3)
    .sort((x, y) => y.nota - x.nota)
    .map((r) => r.a)
}

export const SUGESTOES = ['agendar', 'novo-paciente', 'receita', 'confirmar', 'pagamento', 'tour']
