# DevLab

DevLab is a local platform engineering CLI designed to diagnose, bootstrap
and observe Docker-based development environments.

## Motivation

Local development environments frequently break due to missing dependencies,
misconfigured Docker setups or lack of visibility into runtime issues.
These problems increase onboarding time and slow down daily development.

DevLab aims to standardize environment validation, infrastructure lifecycle
management and log observability to reduce setup friction and debugging time.

## Scope

DevLab focuses exclusively on local development environments.

It does not replace production orchestration tools such as Kubernetes,
nor does it manage application-level business logic. The goal is to improve
developer experience and reliability during local development.

## Features

- Environment diagnostics and validation (`devlab doctor`)
- Infrastructure lifecycle management via Docker Compose (`devlab up`, `devlab down`)
- Structured access to Docker service logs (`devlab logs`)
- Automated log triage and issue classification (`devlab logs:triage`)

## Architecture

DevLab is composed of the following components:

- A Node.js CLI written in TypeScript
- Docker Compose-based infrastructure definitions
- Service dependencies (Postgres and Redis)
- A log-based observability and triage pipeline

The CLI acts as an orchestration and diagnostic layer, while Docker is
responsible for running and isolating infrastructure services.

## Requirements

- Node.js >= 18
- Docker with Docker Compose v2
- pnpm
- WSL2 (for Windows environments)

## Installation

```bash
git clone https://github.com/your-username/devlab.git
cd devlab
pnpm install
pnpm -C packages/cli build
pnpm -C packages/cli link --global

## Comands
devlab doctor
devlab up
devlab logs
devlab logs:triage
devlab down
# DevLab
