# Sistema de Dízimos - entrega inicial
Estrutura:
- backend: FastAPI (app)
- frontend: React (simples)
- docker-compose.yml com serviços: db (postgres), backend, frontend

Instruções rápidas:
1. Ajuste variáveis de ambiente (SECRET para JWT, senhas).
2. Build e run: `docker-compose up --build`
3. Backend em http://localhost:8000
4. Frontend em http://localhost:3000

Notas:
- O projeto entregue é um MVP. Autenticação, validações, permissões e segurança precisam ser refinadas antes de uso em produção.
- Impressão térmica: implementado como geração de PDF; impressão física depende do sistema que envia o PDF para a impressora térmica.
