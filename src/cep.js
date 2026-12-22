// Preenche o endereço pelo CEP (ViaCEP, como o legado). Falha ou CEP inexistente nao altera o formulario.
export async function lookupCep(value) {
  const digits = String(value).replace(/\D/g, '')
  if (digits.length !== 8) return null
  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: AbortSignal.timeout(8000) })
    const data = response.ok ? await response.json() : null
    if (!data || data.erro) return null
    return { street: data.logradouro, neighborhood: data.bairro, city: data.localidade, state: data.uf, ibge: data.ibge }
  } catch {
    return null
  }
}

/** Handler `(campo, valor)` de um formulário: ao completar o CEP, preenche os campos de endereço que ele tiver. */
export const cepAware = setValues => (name, value) => {
  setValues(previous => ({ ...previous, [name]: value }))
  if (name !== 'zip') return
  lookupCep(value).then(address => address && setValues(previous => previous.zip !== value ? previous : {
    ...previous,
    ...Object.fromEntries(Object.entries(address).filter(([key, found]) => found && key in previous)),
  }))
}
