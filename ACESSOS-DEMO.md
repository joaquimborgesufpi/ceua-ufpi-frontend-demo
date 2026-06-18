# Acessos do ambiente demonstrativo

Este diretorio `ceua-ufpi-frontend-demo` usa autenticacao simulada, sem backend real.

## Senha unica para todos os perfis

`Demo@123456`

## Usuarios demonstrativos

- `admin.demo@ufpi.edu.br`
  - perfis: `ADMIN`, `SECRETARIA`, `MEMBRO_CEUA`

- `secretaria.demo@ufpi.edu.br`
  - perfis: `SECRETARIA`

- `relator.demo@ufpi.edu.br`
  - perfis: `MEMBRO_CEUA`

- `solicitante.demo@ufpi.edu.br`
  - perfis: `ESTUDANTE_PESQUISADOR`

- `pendente.demo@ufpi.edu.br`
  - perfis: `ESTUDANTE_PESQUISADOR`
  - status: `PENDENTE_VALIDACAO`

## Observacoes

- os dados sao ficticios;
- o login e validado apenas no mock do demo;
- nenhuma informacao vai para banco real;
- as acoes sao simuladas com persistencia local no navegador.
