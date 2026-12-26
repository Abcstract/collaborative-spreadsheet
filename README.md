# Collaborative Spreadsheet

A full-stack, real-time collaborative spreadsheet application using a distributed microservices architecture. Users can create, edit, and share spreadsheets, with changes automatically synchronized across connected clients.

## Features

- Real-time collaborative editing through WebSockets
- Persistent data storage using SQLite
- Formula evaluation and automatic recalculation of dependent cells
- Incremental loading of spreadsheet rows
- REST API communication between backend services
- Round-robin load balancing across two compute instances
- Distributed cache synchronization
- Containerized services using Podman

## Technologies

| Technology | Purpose |
| --- | --- |
| TypeScript | Frontend and backend development |
| Svelte | User interface |
| Node.js | Server-side execution |
| Express | HTTP servers and REST APIs |
| SQLite | Persistent data storage |
| WebSockets | Real-time client communication |
| TCP sockets | Communication with the message queue |
| Podman | Containerization |

## System Architecture

The application runs across five separate containers, allowing services to operate independently.

| Service | Responsibility |
| --- | --- |
| Spreadsheet server | Serves the frontend, handles WebSocket connections, and forwards requests to compute instances |
| Compute instance 1 | Processes spreadsheet updates, evaluates formulas, and maintains a local cache |
| Compute instance 2 | Provides an additional instance for distributing computational workload |
| Storage service | Handles database operations and persistent data storage |
| Message queue | Forwards cache update messages between compute instances |

### Real-Time Collaboration

Clients establish WebSocket connections with the spreadsheet server and subscribe to updates for their current spreadsheet.

When a user modifies a cell, the request is processed by the backend, and the resulting updates are broadcast to subscribed clients. This allows multiple users to edit the same spreadsheet without refreshing their pages.

### Persistent Storage

Spreadsheet data is stored in a SQLite database rather than solely in server memory. SQL tables and prepared statements are used to store, retrieve, and update spreadsheet data.

This allows spreadsheet data to persist after the application is shut down or restarted.

### Formula Evaluation

Formula dependencies are tracked using a directed acyclic graph (DAG). When a cell is modified, dependent formulas are automatically recalculated.

The application uses a custom formula syntax. For example:

```
=@R0C0 + @R1C0
```

This adds the values of the first two cells in the first column.

Users can view and edit existing formulas by enabling the **Show Formulas** checkbox.

### Load Balancing

The spreadsheet server uses a round-robin load balancer to alternate requests between two compute instances. This distributes computational work across multiple instances rather than relying on a single compute service.

### Cache Synchronization

Each compute instance maintains an in-memory cache to reduce repeated requests to the storage service.

When spreadsheet data is modified, changes are written to persistent storage and communicated to the other compute instance through the message queue using TCP sockets.

This allows the compute instances to synchronize their local caches without directly communicating with each other.

## Setup

### Requirements

- Git
- Podman

### Installation

Clone the repository:

```bash
git clone https://github.com/Abcstract/collaborative-spreadsheet.git
cd collaborative-spreadsheet
```

On macOS or Windows, start the Podman machine if it is not already running:

```bash
podman machine start
```

Install dependencies inside the container environment:

```bash
podman run --rm -v "$PWD":/home/dev -w /home/dev docker.io/library/node npm install
```

Build the shared packages and frontend:

```bash
podman run --rm -v "$PWD":/home/dev -w /home/dev docker.io/library/node bash -c "npm run build:types && npm run build:formula && npm run build:sheet-svc && npm run build:compute-svc && npm run build:svelte-client"
```

### Running the Application

Start the five containers:

```bash
bash scripts/start.sh
```

Verify that all five containers are running:

```bash
podman ps
```

Open the application in a web browser:

http://localhost:3456

### Testing Collaboration

1. Create a spreadsheet.
2. Copy the spreadsheet URL and open it in another browser window.
3. Modify a cell in either window.
4. Verify that the change appears in both windows.

Users on the same local network can also connect by replacing `localhost` in the spreadsheet URL with the host machine's local IP address, provided the network permits the connection.

## Acknowledgments

This project was completed as part of CSC 3001: Modern Application Development at Cal Poly SLO during Fall 2026.

The application was developed collaboratively throughout a series of course assignments, building upon instructor-provided starter code and supporting components. The original team commit history has been preserved in this repository.
