# Configuracao da Railway (IaC)

`railway.ts` descreve **somente o servico deste repositorio** (particao `frontend`); variaveis ficam no painel.
A Railway nao le este arquivo no deploy: mudancas so valem depois de `railway config apply`.

Requer a CLI da Railway vinculada ao projeto (`railway link`). Na raiz do repositorio, depois de `npm ci`:

```bash
npm install --no-save railway@3.26.0
npm exec --yes --package=node@22 -- env _="$(which railway)" railway config plan   # somente leitura
npm exec --yes --package=node@22 -- env _="$(which railway)" railway config apply  # aplica, apos revisar o plan
npm ci                                                                           # remove o SDK temporario
```

O SDK exige Node 22; o `_=` informa a ele qual CLI esta em uso quando ela e chamada pelo `npm exec`.
