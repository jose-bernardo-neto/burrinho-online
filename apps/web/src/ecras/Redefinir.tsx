import { faArrowLeft, faKey } from '@fortawesome/free-solid-svg-icons'
import { type FormEvent, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Rodape } from '../componentes/Rodape.tsx'
import { authCliente, mensagemErroAuth } from '../lib/auth.ts'

interface Props {
  token: string | null
  aoTerminar: () => void
}

/** Escolher uma palavra-passe nova a partir do link enviado por email. */
export function Redefinir({ token, aoTerminar }: Props) {
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState(token ? '' : 'Link inválido. Pede outro.')
  const [feito, setFeito] = useState(false)

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    if (!token) return
    const r = await authCliente.resetPassword({ newPassword: senha, token })
    if (r.error) setErro(mensagemErroAuth(r.error))
    else setFeito(true)
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-4 sm:p-6">
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoTerminar}>
          Início
        </Botao>
        <Logo tamanho="pequeno" />
        <span />
      </header>
      <h1 className="texto-brilho text-center font-display text-3xl text-tinta uppercase">
        Nova palavra-passe
      </h1>
      <form onSubmit={submeter} className="painel filete-ouro flex flex-col gap-4 p-4 sm:p-6">
        {feito ? (
          <>
            <p className="text-ouro-300">Palavra-passe alterada. Já podes entrar.</p>
            <Botao onClick={aoTerminar}>Continuar</Botao>
          </>
        ) : (
          <>
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Palavra-passe nova (mín. 8)"
              aria-label="Palavra-passe nova"
              className="h-12 w-full rounded-xl border border-breu-600 bg-breu-950 px-4 text-lg focus:border-rubi-500 focus:outline-none"
            />
            {erro && <p className="text-rubi-300">{erro}</p>}
            <Botao type="submit" icone={faKey} disabled={!token}>
              Guardar
            </Botao>
          </>
        )}
      </form>
      <Rodape className="mt-auto" />
    </main>
  )
}
