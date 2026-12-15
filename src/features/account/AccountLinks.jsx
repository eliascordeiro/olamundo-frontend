import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import { useResetPassword, useVerifyEmail } from '../../queries'
import '../platform/platform.css'

export function ResetPassword({ token, onDone }) {
  const mutation = useResetPassword()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (new TextEncoder().encode(password).length > 72) {
      setError('A senha deve ter no máximo 72 bytes. Reduza a quantidade de caracteres especiais.')
      return
    }
    if (password !== confirm) {
      setError('As senhas não são iguais.')
      return
    }
    try {
      await mutation.mutateAsync({ token, password })
      setDone(true)
    } catch (err) {
      setError(err.message)
    }
  }

  return <main className="invite-screen">
    {done ? <section className="platform-form" aria-label="Senha redefinida">
      <h3>Senha redefinida.</h3>
      <p className="catalog-hint">Pronto! Por segurança, você foi desconectado de todos os aparelhos. Entre com a nova senha.</p>
      <button type="button" className="primary-button" onClick={onDone}>Ir para o login <Icon name="arrow" size={19} /></button>
    </section> : <form className="platform-form" aria-label="Redefinir senha" onSubmit={submit}>
      <h3>Criar uma nova senha</h3>
      <p className="catalog-hint">Escolha uma senha exclusiva com 12 a 72 caracteres. O link só pode ser usado uma vez.</p>
      <fieldset disabled={mutation.isPending}>
        <label>Nova senha<input required type={show ? 'text' : 'password'} minLength={12} maxLength={72} autoComplete="new-password"
          value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label>Repita a nova senha<input required type={show ? 'text' : 'password'} minLength={12} maxLength={72} autoComplete="new-password"
          value={confirm} onChange={(event) => setConfirm(event.target.value)} /></label>
        <label className="check-line"><input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} /> Mostrar senhas</label>
        {error && <div className="alert alert-error" role="alert">{error}</div>}
        <button className="primary-button" type="submit">{mutation.isPending ? 'Salvando...' : 'Salvar nova senha'}</button>
        <button className="secondary-button" type="button" onClick={onDone}>Voltar ao login</button>
      </fieldset>
    </form>}
  </main>
}

export function VerifyEmail({ token, onDone }) {
  const mutation = useVerifyEmail()
  const started = useRef(false)
  const [state, setState] = useState({ status: 'loading', message: '' })

  useEffect(() => {
    if (started.current) return
    started.current = true
    mutation.mutateAsync({ token })
      .then(() => setState({ status: 'ok', message: '' }))
      .catch((err) => setState({ status: 'error', message: err.message }))
  }, [mutation, token])

  return <main className="invite-screen">
    <section className="platform-form" aria-label="Confirmação de e-mail" aria-live="polite">
      {state.status === 'loading' && <p role="status"><span className="spinner" /> Confirmando seu e-mail...</p>}
      {state.status === 'ok' && <>
        <h3>E-mail confirmado.</h3>
        <p className="catalog-hint">Obrigado! Sua conta agora pode recuperar o acesso por e-mail.</p>
      </>}
      {state.status === 'error' && <>
        <h3>Não foi possível confirmar.</h3>
        <div className="alert alert-error" role="alert">{state.message}</div>
        <p className="catalog-hint">Entre na sua conta e peça um novo e-mail de confirmação.</p>
      </>}
      {state.status !== 'loading' && <button type="button" className="primary-button" onClick={onDone}>Continuar <Icon name="arrow" size={19} /></button>}
    </section>
  </main>
}
