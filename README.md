# Project Management System

A full-featured project management system built with React, Express, PostgreSQL, and Docker.

## Features

- 📋 **Project Management** - Create, update, and organize projects
- ✅ **Task Tracking** - Kanban-style task board with drag support
- 👥 **Team Collaboration** - Add members, assign tasks
- 💬 **Comments** - Discuss tasks with your team
- 📊 **Dashboard** - Overview stats and activity timeline
- 🔐 **Authentication** - Secure JWT-based auth

## Tech Stack

- **Frontend**: React 18 + Vite + Tailwind CSS + TypeScript
- **Backend**: Node.js + Express + TypeScript
- **Database**: PostgreSQL 15
- **ORM**: Prisma
- **Container**: Docker + Docker Compose

## Quick Start

### Prerequisites

- Docker & Docker Compose

### Run with Docker

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Access

- **Frontend**: http://localhost:3101
- **Backend API**: http://localhost:5011
- **Health Check**: http://localhost:5011/api/health

## Ports

| Service | Port |
|---------|------|
| Frontend | 3101 |
| Backend API | 5011 |
| PostgreSQL | 5433 |

## API Endpoints

### Auth
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login
- `GET /api/auth/me` - Get current user

### Projects
- `GET /api/projects` - List projects
- `POST /api/projects` - Create project
- `GET /api/projects/:id` - Get project details
- `PUT /api/projects/:id` - Update project
- `DELETE /api/projects/:id` - Delete project
- `POST /api/projects/:id/members` - Add member
- `DELETE /api/projects/:id/members/:userId` - Remove member

### Tasks
- `GET /api/tasks` - List tasks
- `POST /api/tasks` - Create task
- `GET /api/tasks/:id` - Get task details
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task
- `POST /api/tasks/reorder` - Reorder tasks

### Comments
- `GET /api/comments/task/:taskId` - Get task comments
- `POST /api/comments` - Create comment
- `PUT /api/comments/:id` - Update comment
- `DELETE /api/comments/:id` - Delete comment

### Dashboard
- `GET /api/dashboard/stats` - Get dashboard statistics
- `GET /api/dashboard/activity` - Get recent activity

## Development

### Backend
```bash
cd backend
npm install
cp .env.example .env
npm run prisma:dev  # Run migrations
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

## Default Credentials

On first run, create an account via the registration page at http://localhost:3101/register

## Environment Variables

### Backend
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - Secret for JWT tokens
- `PORT` - API port (default: 5011)

### Frontend
- `VITE_API_URL` - Backend API URL

---

Built with ❤️ for InnovateHub
