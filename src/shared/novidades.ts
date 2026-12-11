// O que mudou em cada versão. A primeira da lista é a versão atual: ao entrar depois de
// atualizar, cada pessoa vê uma vez a janela "Novidades".

export interface Novidade {
  versao: string
  data: string
  itens: { titulo: string; texto: string; tour?: string; gestor?: boolean }[]
}

export const NOVIDADES: Novidade[] = [
  {
    versao: '0.11.0',
    data: '2026-12-11',
    itens: [
      {
        titulo: 'Mensagens com card da Clinical Dents',
        texto: 'Ao clicar em "Enviar no WhatsApp", o card da mensagem (confirmação, agendamento, retorno, aniversário ou pós-consulta) já sai preenchido com o nome, o dia e a hora, e fica copiado. Na conversa, aperte Ctrl+V para colar a imagem e depois Enter.'
      },
      {
        titulo: 'Paciente confirma, remarca ou cancela com um toque',
        texto: 'A confirmação de consulta leva um link. O paciente abre e escolhe Confirmar, Preciso remarcar ou Cancelar. A resposta chega sozinha em até 2 minutos: a consulta fica confirmada (ou cancelada) na agenda e aparece um aviso no computador. Precisa do agendamento online configurado.'
      },
      {
        titulo: 'Nova mensagem: pós-consulta',
        texto: 'Em Mensagens, a aba "Pós-consulta" lista quem foi atendido hoje e ontem, para agradecer a visita. O texto pode ser mudado em Configurações.'
      }
    ]
  },
  {
    versao: '0.10.1',
    data: '2026-12-11',
    itens: [
      {
        titulo: 'Primeira atualização automática',
        texto: 'Esta versão chegou sozinha pela internet. Daqui para frente, toda novidade aparece assim: baixa sem atrapalhar e você só clica no aviso verde.'
      }
    ]
  },
  {
    versao: '0.10.0',
    data: '2026-12-10',
    itens: [
      {
        titulo: 'O sistema se atualiza sozinho',
        texto: 'Quando sair uma versão nova, ela é baixada pela internet sem atrapalhar o trabalho. Aparece um aviso verde no menu: é só clicar para reiniciar e atualizar (ou ela instala sozinha na próxima vez que o sistema fechar).'
      },
      { titulo: 'Ícone e instalador com a logo', texto: 'O Clinical Dents agora tem o ícone da Clinical Dents na área de trabalho e na barra de tarefas.' }
    ]
  },
  {
    versao: '0.9.0',
    data: '2026-12-10',
    itens: [
      {
        titulo: 'Ajuda dentro do sistema',
        texto: 'Clique no botão "?" no canto da tela e pergunte do seu jeito, por exemplo "como faço uma receita?". A resposta vem na hora, mesmo sem internet.'
      },
      {
        titulo: 'Tour guiado',
        texto: 'A ajuda mostra na tela, passo a passo, onde clicar para agendar, cadastrar paciente, emitir receita, mandar mensagens e muito mais.',
        tour: 'geral'
      },
      {
        titulo: 'Novidades a cada versão',
        texto: 'Sempre que o sistema for atualizado, esta janela mostra rapidinho o que mudou.'
      }
    ]
  },
  {
    versao: '0.8.0',
    data: '2026-12-10',
    itens: [
      {
        titulo: 'Notebook com os mesmos dados da recepção',
        texto: 'Em Configurações › Rede do consultório, o computador da recepção vira a central e o notebook usa os mesmos pacientes e a mesma agenda pela rede.',
        gestor: true
      }
    ]
  },
  {
    versao: '0.7.0',
    data: '2026-12-10',
    itens: [
      { titulo: 'Login para cada pessoa', texto: 'Cada um entra com o próprio usuário e senha. A secretária não vê o prontuário clínico.' },
      { titulo: 'Documentos com papel timbrado', texto: 'Receita, atestado, recibo e orçamento saem com a logo e o CRO.' },
      { titulo: 'Visual novo', texto: 'Cores e letras iguais à identidade da Clinical Dents.' }
    ]
  }
]

export const VERSAO_ATUAL = NOVIDADES[0].versao

/** Compara "0.10.0" com "0.9.0" número a número. */
export function versaoMaior(a: string, b: string): boolean {
  const x = a.split('.').map(Number)
  const y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  }
  return false
}
