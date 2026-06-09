# F4 Docker-Wrapped Diagrams

The following diagrams are prepared for `Form 4 - Implementation` and are designed to be:

- black and white,
- based on the actual code structure,
- arranged with straight-line flow,
- and detailed enough to support the written discussion in Section A.

## Figure A.1 Docker-Based Implementation Environment and System Layers

```mermaid
%%{init: { "theme": "base", "themeVariables": { "primaryColor": "#ffffff", "primaryBorderColor": "#000000", "primaryTextColor": "#000000", "lineColor": "#000000", "secondaryColor": "#ffffff", "tertiaryColor": "#ffffff", "clusterBkg": "#ffffff", "clusterBorder": "#000000" }, "flowchart": { "curve": "linear" } } }%%
flowchart LR

    subgraph DC["Docker Compose Runtime Environment"]
        direction LR

        subgraph FE["Frontend Container (Vite + React + Tailwind CSS)"]
            direction TB
            PUB["Public and Access Pages
            /
            /login
            /forgot-password
            /reset-password
            /register/driver
            /register/vendor
            /register/procurement
            /waiting-approval
            /onboarding"]
            ADM["Admin Workspace Pages
            /admin
            /admin/dashboard
            /admin/profile
            /admin/pickup
            /admin/route
            /admin/route/:routeId
            /admin/monitoring
            /admin/history
            /admin/report-route
            /admin/report-issue
            /admin/driver
            /admin/vehicle
            /admin/pickup-nodes
            /admin/pickup-schedules
            /admin/depots
            /admin/account
            /admin/account/:role/:id"]
            DRV["Driver Workspace Pages
            /driver/dashboard
            /driver/route
            /driver/history
            /driver/notifications
            /driver/profile"]
            VEN["Vendor Workspace Pages
            /vendor/dashboard
            /vendor/setup
            /vendor/profile
            /vendor/documents
            /vendor/analytics
            /vendor/notifications
            /vendor/feedback"]
            PROC["Procurement Workspace Pages
            /procurement/dashboard
            /procurement/vendors
            /procurement/vendors/:vendorId
            /procurement/evaluation
            /procurement/evaluation-criteria
            /procurement/recommendations
            /procurement/history
            /procurement/ranking
            /procurement/analytics
            /procurement/profile"]
        end

        subgraph BE["Backend Container (FastAPI Application Layer)"]
            direction TB
            AUTH["Auth and Access Control
            token validation
            current user lookup
            approval check
            role guard"]
            API_ADMIN["Admin Router
            /admin"]
            API_DRIVER["Driver Router
            /driver"]
            API_PICKUP["Pickup Router
            /pickup"]
            API_PROC["Procurement Router
            /procurement"]
            API_RES["Resources Router
            /resources"]
            API_ROUTE["Route Router
            /route"]
            API_VENDOR["Vendor Router
            /vendor"]
            API_VENDORS["Vendors Router
            /vendors"]
            SCHED["Backend Startup Tasks
            vendor table init
            procurement table init
            driver route table init
            pickup generation scheduler"]
        end

        subgraph WORKER["Optimization Worker Container"]
            direction TB
            OW["Background Optimization Worker
            queued optimization execution
            clustering and route processing"]
        end

        subgraph AUX["Supporting Containers"]
            direction TB
            N8N["n8n Container
            chatbot workflow service"]
            OSRM["Optional OSRM Container
            road-network routing
            travel matrix and route geometry"]
        end
    end

    subgraph EXT["External Data and Analysis Services"]
        direction TB
        DB["Supabase / PostgreSQL
        profiles
        depots
        vehicles
        drivers
        pickup_nodes
        pickup_jobs
        optimization_runs
        clusters
        routes
        route_stops
        issues
        vendor records"]
        ST["Storage Services
        vendor document URLs
        route evidence URLs
        uploaded supporting files"]
        LOGIC["Analytical Logic
        route optimization algorithms
        vendor evaluation logic
        ranking and scoring support"]
    end

    PUB --> AUTH
    ADM --> AUTH
    DRV --> AUTH
    VEN --> AUTH
    PROC --> AUTH

    ADM --> API_ADMIN
    ADM --> API_PICKUP
    ADM --> API_RES
    ADM --> API_ROUTE
    DRV --> API_DRIVER
    VEN --> API_VENDOR
    VEN --> API_VENDORS
    PROC --> API_PROC
    PROC --> API_VENDORS
    PROC --> API_VENDOR

    AUTH --> DB
    API_ADMIN --> DB
    API_DRIVER --> DB
    API_PICKUP --> DB
    API_PROC --> DB
    API_RES --> DB
    API_ROUTE --> DB
    API_VENDOR --> DB
    API_VENDORS --> DB

    API_ROUTE --> LOGIC
    API_PROC --> LOGIC
    API_VENDOR --> ST
    API_DRIVER --> ST
    OW --> API_ROUTE
    API_ROUTE --> OSRM
    BE --> N8N
```

**Suggested caption**

Figure A.1 illustrates the final implementation environment of the system. All application-facing services are executed within a Docker Compose runtime environment, including the frontend container, backend container, optimization worker, and supporting containers. The frontend provides role-based workspaces, the backend exposes protected REST endpoints and startup services, and external data services support persistence, storage, and analytical processing.

**How to discuss this figure**

- Start from the outer `Docker Compose Runtime Environment`.
- Explain that Docker is the execution wrapper, not the business logic itself.
- Move inward to the frontend container and describe user-facing workspaces.
- Continue to the backend container and explain how routers organize business logic.
- End with the external data and analysis services that store records and support route and vendor processing.

## Figure A.2 Role Menu Structure and Backend Module Mapping

```mermaid
%%{init: { "theme": "base", "themeVariables": { "primaryColor": "#ffffff", "primaryBorderColor": "#000000", "primaryTextColor": "#000000", "lineColor": "#000000", "secondaryColor": "#ffffff", "tertiaryColor": "#ffffff", "clusterBkg": "#ffffff", "clusterBorder": "#000000" }, "flowchart": { "curve": "linear" } } }%%
flowchart LR

    subgraph DC["Docker Compose Runtime Environment"]
        direction LR

        subgraph MENUS["Frontend Menu Structure"]
            direction TB
            M_ADMIN["Operational Admin Menus
            Dashboard
            Profile
            Pickup Data
            Route Optimization
            Route Detail
            Route Monitoring
            Route History
            Route Summary
            Issue Summary
            Driver Management
            Vehicle Management
            Pickup Nodes
            Pickup Schedules
            Depot Management
            Account Management"]

            M_DRIVER["Driver Menus
            Dashboard
            Route
            History
            Notifications
            Profile"]

            M_VENDOR["Vendor Menus
            Dashboard
            Qualification Setup
            Qualification Files
            Analytics
            Approval Status
            Feedback"]

            M_PROC["Procurement Menus
            Dashboard
            Vendor Management
            Vendor Detail
            Vendor Evaluation
            Evaluation Criteria
            Recommendations
            History
            Ranking
            Analytics
            Profile"]
        end

        subgraph MODULES["Backend Functional Modules"]
            direction TB
            MOD_AUTH["Authentication Module
            login protection
            token validation
            approval redirect
            role enforcement"]

            MOD_RES["Operational Resource Module
            depots
            vehicles
            drivers
            pickup nodes
            pickup schedules"]

            MOD_PICKUP["Pickup Processing Module
            pickup jobs
            pickup validation
            send to optimization"]

            MOD_ROUTE["Route Module
            optimization run
            cluster generation
            route sequencing
            route detail
            assign driver
            monitoring
            history
            issue summary"]

            MOD_DRIVER["Driver Execution Module
            active route
            start route
            reject route
            interrupt route
            complete stop
            location update"]

            MOD_VENDOR["Vendor Qualification Module
            vendor profile
            capability data
            document upload
            document verification
            review history"]

            MOD_PROC["Procurement Evaluation Module
            criteria loading
            monthly evaluation
            weighted scoring
            ranking output
            recommendation support"]
        end
    end

    M_ADMIN --> MOD_AUTH
    M_ADMIN --> MOD_RES
    M_ADMIN --> MOD_PICKUP
    M_ADMIN --> MOD_ROUTE

    M_DRIVER --> MOD_AUTH
    M_DRIVER --> MOD_DRIVER

    M_VENDOR --> MOD_AUTH
    M_VENDOR --> MOD_VENDOR

    M_PROC --> MOD_AUTH
    M_PROC --> MOD_VENDOR
    M_PROC --> MOD_PROC
```

**Suggested caption**

Figure A.2 shows how the frontend menu structure maps to the implemented backend modules. Each role accesses a different set of menus, and each menu group is connected to the business logic required to support that workspace. This figure is useful for explaining that the implemented interface is not only visual, but directly tied to role-based backend functions.

**How to discuss this figure**

- Explain the menus role by role.
- For admin, emphasize that the workspace spans planning, resources, and route operations.
- For driver, emphasize execution and progress reporting.
- For vendor, emphasize qualification and document submission.
- For procurement, emphasize evaluation, ranking, and review-oriented workflows.

## Figure A.3 Route Optimization Data Flow and Route Execution Lifecycle

```mermaid
%%{init: { "theme": "base", "themeVariables": { "primaryColor": "#ffffff", "primaryBorderColor": "#000000", "primaryTextColor": "#000000", "lineColor": "#000000", "secondaryColor": "#ffffff", "tertiaryColor": "#ffffff", "clusterBkg": "#ffffff", "clusterBorder": "#000000" }, "flowchart": { "curve": "linear" } } }%%
flowchart LR

    subgraph DC["Docker Compose Runtime Environment"]
        direction LR

        subgraph ADMINFLOW["Admin Route Planning Flow"]
            direction LR
            A1["Pickup Data Page"]
            A2["Create Optimization Run"]
            A3["Generate Clusters"]
            A4["Optimize Routes"]
            A5["Open Route Detail"]
            A6["Assign Driver"]
            A7["Route Monitoring and History"]
        end

        subgraph DRIVERFLOW["Driver Execution Flow"]
            direction LR
            D1["Driver Dashboard"]
            D2["Open Assigned Route"]
            D3["Start Route"]
            D4["Complete Stop
            optional quantity
            optional issue note
            optional proof photo"]
            D5["Reject or Interrupt Route"]
        end

        subgraph ROUTEAPI["Route and Driver Backend Logic"]
            direction TB
            R1["Route API
            create run
            clustering
            optimize
            route detail
            assign driver
            monitoring"]
            R2["Driver API
            dashboard
            start route
            complete stop
            reject route
            interrupt route
            push location"]
            R3["Optimization Worker
            queued route processing"]
            R4["Route Runtime
            OSRM if available
            haversine fallback if unavailable"]
        end
    end

    subgraph DATA["Persistent Route Data Records"]
        direction TB
        T1["pickup_jobs"]
        T2["optimization_runs"]
        T3["optimization_run_jobs"]
        T4["clusters"]
        T5["cluster_jobs"]
        T6["routes"]
        T7["route_stops"]
        T8["driver_confirmations"]
        T9["route_executions"]
        T10["stop_executions"]
        T11["issues"]
        T12["driver_locations"]
    end

    A1 --> A2 --> A3 --> A4 --> A5 --> A6 --> A7
    D1 --> D2 --> D3 --> D4
    D2 --> D5
    D3 --> D5

    A2 --> R1
    A3 --> R1
    A4 --> R3
    A5 --> R1
    A6 --> R1
    A7 --> R1

    D1 --> R2
    D2 --> R2
    D3 --> R2
    D4 --> R2
    D5 --> R2

    R1 --> R4
    R3 --> R1

    R1 --> T1
    R1 --> T2
    R1 --> T3
    R1 --> T4
    R1 --> T5
    R1 --> T6
    R1 --> T7
    R1 --> T8

    R2 --> T8
    R2 --> T9
    R2 --> T10
    R2 --> T11
    R2 --> T12
```

**Suggested caption**

Figure A.3 presents the route optimization and route execution lifecycle in the implemented system. The process begins from pickup data preparation and optimization run creation, continues through clustering and route generation, and ends in driver execution, route completion, issue handling, and route monitoring. The figure also shows how each stage is persisted into specific route-related tables.

**How to discuss this figure**

- Use this figure when explaining subsection `A.4 Route Optimization Module Implementation`.
- Mention that planning starts from the admin side and execution continues on the driver side.
- Emphasize that route outputs are not temporary results; they are stored in route-related tables for traceability.
- Mention that OSRM is used when available, while haversine remains as the fallback processing mode.

## Figure A.4 Vendor Qualification and Evaluation Flow

```mermaid
%%{init: { "theme": "base", "themeVariables": { "primaryColor": "#ffffff", "primaryBorderColor": "#000000", "primaryTextColor": "#000000", "lineColor": "#000000", "secondaryColor": "#ffffff", "tertiaryColor": "#ffffff", "clusterBkg": "#ffffff", "clusterBorder": "#000000" }, "flowchart": { "curve": "linear" } } }%%
flowchart LR

    subgraph DC["Docker Compose Runtime Environment"]
        direction LR

        subgraph VFLOW["Vendor Flow"]
            direction LR
            V1["Vendor Profile"]
            V2["Vendor Capability Data"]
            V3["Document Upload"]
            V4["Document Status Review"]
        end

        subgraph PFLOW["Procurement and Reviewer Flow"]
            direction LR
            P1["Vendor Management"]
            P2["Vendor Detail Review"]
            P3["Evaluation Criteria"]
            P4["Monthly Evaluation"]
            P5["Ranking and Recommendations"]
        end

        subgraph VAPI["Vendor and Procurement Backend Logic"]
            direction TB
            B1["Vendor Module
            profile creation
            profile update
            document metadata
            approve or reject document
            qualification state"]
            B2["Evaluation Module
            criteria version
            weighted score
            monthly assessment
            ranking output
            ML support or fallback"]
        end
    end

    subgraph VDATA["Vendor and Evaluation Records"]
        direction TB
        S1["vendor profile records"]
        S2["company and capability records"]
        S3["vendor document records"]
        S4["review history records"]
        S5["evaluation criteria records"]
        S6["vendor performance records"]
        S7["evaluation item records"]
        S8["ranking and recommendation output"]
    end

    V1 --> V2 --> V3 --> V4
    P1 --> P2 --> P3 --> P4 --> P5

    V1 --> B1
    V2 --> B1
    V3 --> B1
    V4 --> B1

    P1 --> B1
    P2 --> B1
    P3 --> B2
    P4 --> B2
    P5 --> B2

    B1 --> S1
    B1 --> S2
    B1 --> S3
    B1 --> S4

    B2 --> S5
    B2 --> S6
    B2 --> S7
    B2 --> S8
```

**Suggested caption**

Figure A.4 illustrates the implementation flow of vendor qualification and vendor evaluation. The process begins with vendor profile and document submission, continues with reviewer-side verification and qualification control, and proceeds to procurement-side evaluation, ranking, and recommendation generation. The figure makes clear that vendor onboarding and vendor assessment are connected but handled through separate operational stages.

**How to discuss this figure**

- Use this figure for subsections `A.6 Vendor Profile and Document Implementation` and `A.7 Vendor Evaluation Implementation`.
- Explain that qualification is handled before monthly evaluation.
- State clearly that some advanced procurement views remain prototype-oriented, but the core profile, document, evaluation, and ranking flow is already implemented.

## Writing Tips for the Thesis

To keep the explanation smooth, use the figures in this order:

1. `Figure A.1` for the overall Docker-wrapped implementation environment.
2. `Figure A.2` for role menus and backend module mapping.
3. `Figure A.3` for route optimization and route execution.
4. `Figure A.4` for vendor qualification and evaluation.

Suggested transition sentence:

> After establishing the Docker-based runtime environment shown in Figure A.1, the implementation can be understood more clearly by examining how each role-specific menu is mapped to backend modules and persisted records. Figures A.2 to A.4 therefore explain the operational structure, route-processing lifecycle, and vendor evaluation workflow in greater detail.
