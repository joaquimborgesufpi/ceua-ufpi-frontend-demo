# CEUA Frontend Demo

Esta pasta contem uma versao demonstrativa do frontend da aplicacao CEUA.

## Objetivo

Permitir apresentacao visual de todas as telas sem depender de:

- backend FastAPI;
- banco PostgreSQL;
- Docker;
- autenticacao real;
- uploads reais ou PDF real.

## Como abrir

Opcao mais simples:

1. abrir a pasta `ceua-ufpi-frontend-demo` no VS Code;
2. iniciar o Live Server a partir desta pasta;
3. abrir `index.html`.

Tambem funciona abrindo `index.html` diretamente no navegador, mas o Live Server deixa a navegacao mais previsivel.

## O que esta mockado

- login;
- usuario autenticado;
- protocolos;
- usuarios;
- julgamentos;
- auditoria;
- downloads demonstrativos;
- atualizacoes visuais de status.

## O que nao e real

- nenhuma chamada vai ao backend;
- nenhuma regra institucional esta sendo validada de verdade;
- arquivos baixados sao apenas demonstrativos;
- os dados sao ficticios e persistidos apenas no `localStorage` do navegador.

## Observacao

Esta pasta existe para demonstracao de interface e navegacao. Ela nao substitui a validacao funcional do sistema real.

