import type { ConfigPublica } from '@burrinho/shared'
import { faFacebook, faGoogle } from '@fortawesome/free-brands-svg-icons'
import {
  faArrowLeft,
  faEnvelope,
  faEnvelopeOpenText,
  faKey,
  faPaperPlane,
  faRightToBracket,
  faUserPlus,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type FormEvent, useEffect, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { BotaoSom } from '../componentes/BotaoSom.tsx'
import { Logo } from '../componentes/Logo.tsx'
import { Rodape } from '../componentes/Rodape.tsx'
import { obterConfig } from '../lib/api.ts'
import { authCliente, mensagemErroAuth } from '../lib/auth.ts'
import { tocar } from '../lib/sons.ts'

type Modo = 'entrar' | 'registar' | 'recuperar' | 'confirmar'

interface Props {
  /** Texto a explicar porque é preciso entrar (ex.: "Para criar uma sala…"). */
  motivo?: string
  aoVoltar: () => void
  aoEntrar: () => void
}

const CLASSE_CAMPO =
  'h-12 w-full rounded-xl border border-breu-600 bg-breu-950 px-4 text-lg placeholder:text-breu-500 focus:border-rubi-500 focus:outline-none'

export function Entrar({ motivo, aoVoltar, aoEntrar }: Props) {
  const [modo, setModo] = useState<Modo>('entrar')
  const [config, setConfig] = useState<ConfigPublica>({ sociais: [] })
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  /** Depois de confirmar o email, o link traz a pessoa de volta a esta página. */
  const voltarPara = `${location.pathname}${location.search}`

  useEffect(() => {
    obterConfig().then(setConfig)
  }, [])

  const submeter = async (e: FormEvent) => {
    e.preventDefault()
    setErro('')
    setAviso('')
    setAEnviar(true)
    try {
      if (modo === 'recuperar') {
        const r = await authCliente.requestPasswordReset({
          email,
          redirectTo: `${location.origin}/redefinir`,
        })
        if (r.error) throw r.error
        setAviso('Se existir uma conta com esse email, vais receber um link para a recuperar.')
        return
      }
      if (modo === 'registar') {
        const r = await authCliente.signUp.email({
          email,
          password: senha,
          name: nome.trim(),
          callbackURL: voltarPara,
        })
        if (r.error) throw r.error
        // Sem sessão até confirmar o email.
        tocar('sucesso')
        setModo('confirmar')
        return
      }
      const r = await authCliente.signIn.email({ email, password: senha, callbackURL: voltarPara })
      if (r.error) throw r.error
      tocar('sucesso')
      aoEntrar()
    } catch (falha) {
      const f = falha as { code?: string; status?: number }
      tocar('erro')
      if (f.code === 'EMAIL_NOT_VERIFIED') {
        // O servidor já reenviou o link.
        setModo('confirmar')
        setAviso(mensagemErroAuth(f))
        return
      }
      setErro(mensagemErroAuth(f))
    } finally {
      setAEnviar(false)
    }
  }

  const reenviar = async () => {
    setErro('')
    const r = await authCliente.sendVerificationEmail({ email, callbackURL: voltarPara })
    if (r.error) setErro(mensagemErroAuth(r.error))
    else setAviso('Enviámos outro link. Vê também a pasta de spam.')
  }

  const social = async (provider: 'google' | 'facebook') => {
    setErro('')
    const r = await authCliente.signIn.social({ provider, callbackURL: location.href })
    if (r.error) setErro(mensagemErroAuth(r.error))
  }

  const titulo = {
    entrar: 'Entrar',
    registar: 'Criar conta',
    recuperar: 'Recuperar acesso',
    confirmar: 'Confirma o email',
  }[modo]

  if (modo === 'confirmar') {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-4 sm:p-6">
        <header className="flex items-center justify-between">
          <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoVoltar}>
            Voltar
          </Botao>
          <Logo tamanho="pequeno" />
          <BotaoSom />
        </header>
        <h1 className="texto-brilho text-center font-display text-3xl text-tinta uppercase sm:text-4xl">
          {titulo}
        </h1>
        <section className="painel filete-ouro flex animate-subir flex-col items-center gap-4 p-4 sm:p-4 text-center sm:p-6">
          <FontAwesomeIcon icon={faEnvelopeOpenText} className="text-5xl text-ouro-400" />
          <p className="text-lg">
            Enviámos um link para <strong className="text-tinta">{email}</strong>. Abre-o para
            confirmares a conta — voltas logo para aqui, já com sessão iniciada.
          </p>
          {aviso && <p className="text-ouro-300">{aviso}</p>}
          {erro && (
            <p role="alert" className="text-rubi-300">
              {erro}
            </p>
          )}
          <Botao variante="secundario" icone={faPaperPlane} onClick={reenviar}>
            Reenviar o link
          </Botao>
          {import.meta.env.DEV && (
            <a
              className="text-breu-400 text-sm underline"
              href={`/api/dev/emails?para=${encodeURIComponent(email)}`}
              target="_blank"
              rel="noreferrer"
            >
              Desenvolvimento: ver a caixa de email
            </a>
          )}
          <button
            type="button"
            className="text-ouro-300 text-sm hover:underline"
            onClick={() => {
              setAviso('')
              setModo('entrar')
            }}
          >
            Já confirmei — entrar
          </button>
        </section>
        <Rodape className="mt-auto" />
      </main>
    )
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-4 sm:p-6">
      <header className="flex items-center justify-between">
        <Botao variante="fantasma" tamanho="sm" icone={faArrowLeft} onClick={aoVoltar}>
          Voltar
        </Botao>
        <Logo tamanho="pequeno" />
        <BotaoSom />
      </header>

      <h1 className="texto-brilho text-center font-display text-3xl text-tinta uppercase sm:text-4xl">
        {titulo}
      </h1>
      {motivo && <p className="text-center text-breu-300">{motivo}</p>}

      <section className="painel filete-ouro flex animate-subir flex-col gap-4 p-4 sm:p-6">
        {modo !== 'recuperar' && config.sociais.length > 0 && (
          <>
            <div className="flex flex-col gap-2">
              {config.sociais.includes('google') && (
                <Botao variante="secundario" icone={faGoogle} onClick={() => social('google')}>
                  Continuar com Google
                </Botao>
              )}
              {config.sociais.includes('facebook') && (
                <Botao variante="secundario" icone={faFacebook} onClick={() => social('facebook')}>
                  Continuar com Facebook
                </Botao>
              )}
            </div>
            <p className="flex items-center gap-3 text-breu-500 text-sm before:h-px before:flex-1 before:bg-breu-700 after:h-px after:flex-1 after:bg-breu-700">
              ou com email
            </p>
          </>
        )}

        <form onSubmit={submeter} className="flex flex-col gap-3">
          {modo === 'registar' && (
            <input
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
              maxLength={40}
              autoComplete="nickname"
              placeholder="Nome"
              aria-label="Nome"
              className={CLASSE_CAMPO}
            />
          )}
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            maxLength={254}
            autoComplete="email"
            placeholder="Email"
            aria-label="Email"
            className={CLASSE_CAMPO}
          />
          {modo !== 'recuperar' && (
            <input
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              required
              minLength={8}
              maxLength={128}
              autoComplete={modo === 'registar' ? 'new-password' : 'current-password'}
              placeholder="Palavra-passe (mín. 8)"
              aria-label="Palavra-passe"
              className={CLASSE_CAMPO}
            />
          )}

          {erro && (
            <p role="alert" className="animate-tremer text-rubi-300">
              {erro}
            </p>
          )}
          {aviso && <p className="text-ouro-300">{aviso}</p>}

          <Botao
            type="submit"
            semSom
            disabled={aEnviar}
            icone={{ entrar: faRightToBracket, registar: faUserPlus, recuperar: faEnvelope }[modo]}
          >
            {aEnviar ? 'Um momento…' : titulo}
          </Botao>
        </form>

        <div className="flex flex-col items-center gap-1 text-sm">
          {modo === 'entrar' ? (
            <>
              <button
                type="button"
                className="text-ouro-300 hover:underline"
                onClick={() => setModo('registar')}
              >
                Ainda não tens conta? Cria uma
              </button>
              <button
                type="button"
                className="flex items-center gap-1 text-breu-400 hover:text-tinta"
                onClick={() => setModo('recuperar')}
              >
                <FontAwesomeIcon icon={faKey} /> Esqueci-me da palavra-passe
              </button>
            </>
          ) : (
            <button
              type="button"
              className="text-ouro-300 hover:underline"
              onClick={() => setModo('entrar')}
            >
              Já tenho conta
            </button>
          )}
        </div>
      </section>
      <Rodape className="mt-auto" />
    </main>
  )
}
