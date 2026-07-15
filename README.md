# ⚓ BORDO. — Gestão Náutica para quem trabalha no mar

**BORDO.** é um sistema de gestão náutica focado no trabalhador do mar — marinheiros, técnicos de manutenção, equipe de marinharia e gestores de marina.

> 🚢 Feito pra quem trabalha no mar, não pra quem assiste da marina.

---

## 🎯 Perfis de Usuário

| Perfil | Emoji | Principal função |
|--------|-------|-----------------|
| **Marinheiro & Tripulante** | 🧑‍✈️ | Diário de bordo, check-list, documentos da tripulação, estoque |
| **Equipe de Marinharia** | 🧹 | Ordens de serviço, fotos, relatório de OS |
| **Técnico de Manutenção** | 🔧 | OS com peças, horas trabalhadas, histórico |
| **Gestor / Marina** | 👔 | Painel completo, berços, equipe, faturamento |

## ✨ Funcionalidades

- 📋 **Diário de Bordo Digital** com registro do responsável
- ✅ **Check-list de Segurança** pré-zarpe
- 🔧 **Ordens de Serviço** com fotos e relatório de OS
- 👥 **Controle de Tripulação** e documentos
- 📦 **Gestão de Estoque** de bordo
- ⚓ **Berços** da marina
- 📊 **Dashboard** do gestor
- 🔔 **Central de Notificações**

## 🛠️ Tecnologias

- **React 19** + **Vite 8**
- **JavaScript (JSX)**
- Design System próprio com tema oceânico

## 🚀 Como rodar

```bash
# Instalar dependências
cd bordo-app
npm install

# Rodar em desenvolvimento
npm run dev

# Build para produção
npm run build
```

## 📸 Storage de fotos

As fotos enviadas para OS e embarcações são compactadas no navegador e salvas pelo backend. O banco guarda apenas a URL, provider, chave e tamanho.

Em produção, o caminho recomendado é **Supabase Storage** com fallback local para desenvolvimento.

Variáveis úteis:

```bash
# Supabase Storage em produção
BORDO_STORAGE_PROVIDER=supabase
SUPABASE_URL=https://PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=service-role-key
SUPABASE_STORAGE_BUCKET=bordo-fotos

# Fallback local/desenvolvimento
BORDO_UPLOAD_DIR=/data/uploads

# Opcional: URL pública externa, caso as fotos estejam em CDN/S3.
BORDO_UPLOAD_BASE_URL=https://cdn.exemplo.com/uploads

# Limite do arquivo decodificado no servidor.
BORDO_MAX_PHOTO_BYTES=900000
```

Veja o guia completo em [`docs/SUPABASE_SETUP.md`](docs/SUPABASE_SETUP.md).

## 📂 Estrutura

```
bordo-app/
├── public/
│   └── anchor.svg
├── src/
│   ├── components/        # Componentes reutilizáveis
│   │   ├── AnchorIcon.jsx
│   │   ├── Header.jsx
│   │   └── StatusBadge.jsx
│   ├── data/
│   │   └── mock.js        # Dados mockados do sistema
│   ├── pages/
│   │   ├── Landing.jsx     # Página inicial / marketing
│   │   ├── Login.jsx       # Login + seleção de perfil
│   │   ├── NauticoPro.jsx  # App do marinheiro
│   │   ├── GestorMarina.jsx # Painel do gestor
│   │   ├── Notificacoes.jsx # Central de alertas
│   │   └── TelasSuporte.jsx # Embarcações, galeria, config
│   ├── styles/
│   │   └── theme.js        # Paleta de cores e tipografia
│   ├── App.jsx             # Roteamento principal
│   └── main.jsx            # Entry point
├── index.html
├── vite.config.js
└── package.json
```

## 🎨 Identidade Visual

| Token | Cor |
|-------|-----|
| Ocean `#0A2540` | Azul escuro (fundo) |
| Wave `#1B4F72` | Azul médio |
| Aqua `#17A8BD` | Azul turquesa (destaque) |
| Sand `#F7F3EC` | Areia (seções claras) |
| Fontes | Space Grotesk (display) + Inter (corpo) |

## 🧭 Roadmap

- [x] Backend Node.js com autenticação JWT
- [x] Banco multiempresa com PostgreSQL/Supabase via `DATABASE_URL`
- [x] Upload de fotos com Supabase Storage ou fallback local
- [x] PWA com suporte offline
- [ ] Aceite digital avancado
- [ ] QR Code nas embarcações
- [ ] Notificações push
- [ ] Versão Mobile (React Native / Expo)

## 📄 Licença

Este é um projeto conceitual. Todos os direitos reservados.

---

<p align="center">⚓ <strong>BORDO.</strong> — Gestão Náutica Brasileira</p>
