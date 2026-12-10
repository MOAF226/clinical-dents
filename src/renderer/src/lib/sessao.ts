import { createContext, useContext } from 'react'
import type { UsuarioPublico } from '@shared/types'

/** Quem está usando o sistema agora. */
export const SessaoContexto = createContext<UsuarioPublico | null>(null)

export function useSessao(): UsuarioPublico | null {
  return useContext(SessaoContexto)
}

/** Administrador e desenvolvedor veem tudo; a secretária não vê o prontuário clínico, a equipe nem as configurações. */
export function useGestor(): boolean {
  const s = useSessao()
  return !!s && s.perfil !== 'secretaria'
}
