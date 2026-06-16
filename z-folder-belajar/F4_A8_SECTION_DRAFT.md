## F4 Database Implementation Draft

Note:
- The repository guide currently places Database Implementation in `A.8`.
- If your thesis draft already uses `A.7`, you can keep the numbering and reuse the content below.

### Suggested Section Title

`A.8 Database Implementation`

### Draft Section Content

The database implementation of the Digitalization of Logistics System using Machine Learning at PT WasteforChange Alam Indonesia was developed using PostgreSQL on the Supabase platform. The implemented database uses a relational architecture to support pickup planning, route optimization, operational monitoring, vendor qualification, procurement evaluation, and machine-learning-assisted analysis. Primary key and foreign key constraints are used throughout the schema to maintain referential integrity, transaction consistency, and traceability across operational workflows.

Based on the implemented schema in the current codebase, the database is organized into three major operational modules: (1) logistics pickup and scheduling, (2) vendor and procurement evaluation, and (3) route optimization and operational monitoring. In addition to these core modules, the implementation also includes supporting tables for staging, audit logging, optimization run tracking, and account-linked profile data used by onboarding and approval workflows.

### A.8.1 Logistics Pickup and Scheduling Module

The logistics pickup and scheduling module is designed to manage pickup locations, imported client metadata, recurring schedule configuration, and generated operational pickup jobs. This module forms the input layer for downstream optimization and route execution processes.

The main implemented tables in this module are as follows:

1. `pickup_nodes`
The `pickup_nodes` table stores the master data of waste pickup locations. Its attributes include node code, legacy node identifier, node name, address, village, district, city or regency, service area, latitude, longitude, container information, service type, and active status. This table acts as the primary reference for pickup planning and route generation.

2. `pickup_node_metadata`
The `pickup_node_metadata` table stores extended operational metadata linked one-to-one with each pickup node. The implemented attributes include client code, subscription frequency, subscription dates, package duration, waste quantity breakdown, estimated default bag count, service source information, raw master payload data, and synchronization timestamp. This table supports schedule qualification, historical migration compatibility, and generation of due pickup jobs based on subscription rules.

3. `pickup_node_schedules`
The `pickup_node_schedules` table stores recurring pickup schedule configuration for each pickup node. The implementation includes pickup day, frequency per week, effective date range, and active status. This table is used to determine whether a pickup node should generate a pickup job on a particular service date.

4. `pickup_jobs`
The `pickup_jobs` table stores operational pickup jobs generated for a service date. The implemented attributes include job code, pickup node reference, service date, source type, request status, optimization status, priority, estimated bag count, notes, and locking reference to an optimization run. This table acts as the operational bridge between scheduling data and route optimization execution.

5. Supporting staging tables
The implementation also includes `stg_client_master_data` and `stg_client_pickup_schedules` as staging tables for importing and validating external client reference data before synchronization into the operational metadata layer. These tables support safer data ingestion without directly modifying the live operational tables.

Database Relationship Implementation

The relational structure of this module connects `pickup_nodes` to `pickup_node_metadata` and `pickup_node_schedules`, while `pickup_jobs` references `pickup_nodes` as the operational job instance generated from the schedule and metadata context. In addition, `pickup_jobs` can be linked to `optimization_runs` through `locked_by_run_id`, allowing each generated job to be tracked when it enters the optimization pipeline. Overall, this module provides the database foundation for pickup location management, scheduling, subscription-aware job generation, and logistics preparation.

### A.8.2 Vendor and Procurement Evaluation Module

The vendor and procurement evaluation module is designed to support vendor qualification, company profiling, capability recording, document verification, structured evaluation, and recommendation-oriented procurement analysis. This module combines vendor master records with criteria-based performance evaluation.

The main implemented tables in this module are as follows:

1. `vendors`
The `vendors` table acts as the primary vendor master entity. It stores vendor account and qualification information such as vendor identity, contact information, company name, business type, tax number, service coverage, pricing range, payment terms, operational readiness, qualification status, selection status, review fields, and onboarding risk indicators. This table becomes the main reference for vendor qualification and procurement selection workflows.

2. `companies`
The `companies` table stores additional company profile information associated with vendors in a one-to-one relationship. The implemented structure includes company name, address, city, and creation timestamp. This table supports profile separation and clearer organization of vendor company data.

3. `vendor_capability`
The `vendor_capability` table stores the operational capability profile of each vendor, including vehicle type, service type, capacity unit, and fleet count. This table supports logistics capability assessment during vendor qualification and selection.

4. `vendor_documents`
The `vendor_documents` table manages uploaded vendor qualification documents. The implementation includes document type, file URL, review status, evidence status, rejection reason, expiry date, resubmission count, reviewer information, and timestamps. This table supports document-level verification and resubmission workflows.

5. `evaluation_criteria`
The `evaluation_criteria` table stores procurement evaluation criteria and weighting configuration. The implemented fields include criteria name, criteria code, criteria version, criteria domain, weight, AHP weight, description, scoring guidance, and active status. This table allows procurement criteria to be configured without changing core application logic.

6. `vendor_performance`
The `vendor_performance` table stores vendor evaluation results. The implementation includes evaluation metadata, punctuality score, reliability score, compliance score, total score, weighted total score, AHP score, risk level, recommendation, feedback, machine-learning prediction fields, and decision notes. This table supports periodic vendor assessment and decision-support analysis.

7. `vpe_assessment_item`
The `vpe_assessment_item` table stores detailed item-level scoring records associated with a vendor performance evaluation. The implemented structure includes criteria reference, assessment type, score category, raw score, evidence indicator, evidence status, corrective follow-up field, normalized score, weighted score, and timestamp. This table improves evaluation traceability and auditability.

8. Supporting evaluation tables
The current codebase also defines supporting tables such as `evaluation_criteria_versions`, `ahp_pairwise_comparisons`, and `vendor_review_logs`. These tables support criteria version control, pairwise weighting configuration, and review audit history, and may be mentioned briefly if your figure includes them.

Database Relationship Implementation

In this module, `companies`, `vendor_capability`, and `vendor_documents` each reference `vendors`, while `vpe_assessment_item` references both `vendor_performance` and `evaluation_criteria`. This structure enables the system to connect vendor qualification data with detailed procurement scoring and recommendation outputs. It is also important to note that some onboarding and approval flows in the current application are integrated with the `profiles` table as a supporting account-linked entity, especially for role assignment and review state tracking. Therefore, the implemented procurement database is relational not only at the evaluation level, but also at the account and qualification workflow level.

### A.8.3 Route Optimization and Operational Monitoring Module

The route optimization and operational monitoring module is designed to support optimization run tracking, cluster generation, route construction, stop sequencing, driver confirmation, route execution, incident recording, and driver location monitoring. This module forms the execution and monitoring layer of the logistics system.

The main implemented tables in this module are as follows:

1. `depots`
The `depots` table stores depot or operational hub information, including depot code, name, address, geographic coordinates, and active status. This table acts as the route origin reference in optimization and route generation.

2. `vehicles`
The `vehicles` table stores logistics vehicle data, including vehicle code, legacy vehicle identifier, vehicle type, carrying capacity, plate number, depot reference, fuel type, fuel efficiency, and active or operational status. This table supports capacity-aware clustering and route assignment.

3. `drivers`
The `drivers` table stores driver master data, including driver code, linked profile identifier, full name, phone number, operational status, and default assigned vehicle. This table supports route assignment and driver coordination.

4. `optimization_runs`
The `optimization_runs` table stores each optimization transaction context. The implemented fields include run code, trigger type, run status, service date, batch window, total jobs, total clusters, total routes, timestamps, configuration snapshot, worker queue fields, and error summary. This table is important because it preserves auditability for each clustering and routing process.

5. `optimization_run_jobs`
The `optimization_run_jobs` table stores the many-to-many relationship between an optimization run and the pickup jobs included in that run. This table ensures that each routing batch remains traceable.

6. `clusters`
The `clusters` table stores the output of the pickup grouping process. The implementation includes optimization run reference, cluster code, area label, assigned vehicle, centroid coordinates, total jobs, total bag count, estimated capacity usage, and cluster status.

7. `cluster_jobs`
The `cluster_jobs` table stores the association between clusters and pickup jobs, including stop sequence before and after optimization adjustment. This table supports route refinement and sequence traceability.

8. `routes`
The `routes` table stores route execution plans generated from optimization runs. The implementation includes route code, cluster reference, depot reference, vehicle reference, driver reference, route status, estimated distance, estimated duration, estimated fuel usage, dispatch timestamp, confirmation timestamp, route geometry JSON, route geometry source, and navigation URL.

9. `route_stops`
The `route_stops` table stores the ordered stops of a route. The implemented fields include route reference, pickup job reference, stop order, estimated arrival time, distance from previous stop, travel time from previous stop, and stop status. This table is essential because operational execution is tracked at stop level rather than only at route level.

10. `driver_confirmations`
The `driver_confirmations` table stores route acceptance or rejection records from drivers. The implementation includes route reference, driver reference, confirmation status, confirmation time, and rejection reason.

11. `route_executions`
The `route_executions` table stores route-level execution results. Its fields include execution status, route start and finish time, actual distance, actual duration, and actual fuel usage.

12. `stop_executions`
The `stop_executions` table stores stop-level execution evidence and completion data. The implementation includes arrival time, pickup completion time, actual bag count, issue note, proof photo, GPS coordinates, and execution status. This table supports more detailed operational reporting than route-level summaries alone.

13. `driver_locations`
The `driver_locations` table stores the latest route-linked driver location data for monitoring purposes. The implemented fields include route reference, driver reference, coordinates, heading, speed, tracking source, and timestamps. In the current implementation, this table is also prepared for Supabase realtime publication and row-level access control.

14. `issues`
The `issues` table stores route or pickup-related operational incidents. The implementation includes route reference, pickup job reference, issue type, severity, note, reporter, and report timestamp.

15. `optimization_audit_logs`
The `optimization_audit_logs` table stores audit records generated during the optimization process. The implementation includes event type, message, JSON payload, and timestamp. This table supports operational traceability for clustering and routing activities.

Database Relationship Implementation

The implemented relational structure connects `pickup_jobs` to `optimization_runs`, `clusters`, `routes`, and `route_stops`, while `routes` connect further to `driver_confirmations`, `route_executions`, `driver_locations`, and `issues`. At the resource layer, `vehicles` reference `depots`, and `drivers` can reference both `profiles` and default vehicles. This structure enables the system to preserve traceability from planned pickup generation, to optimization batch formation, to route execution and issue reporting. Overall, the module supports optimization, dispatch, execution monitoring, stop confirmation, and incident recording in an integrated relational workflow.

### Suggested Closing Paragraph

Overall, the implemented PostgreSQL database successfully supports the major operational requirements of the system through a relational schema that integrates pickup scheduling, vendor qualification and evaluation, route optimization, and operational monitoring. The use of structured foreign key relationships, transaction-oriented optimization run records, stop-level execution tables, and supporting audit tables demonstrates that the system database is designed not only for data storage, but also for workflow traceability, analytical processing, and future scalability.

### Writing Notes

- Do not omit `optimization_runs`, `route_stops`, and `stop_executions`, because they are central tables in the actual implementation.
- It is safer to say "machine-learning-assisted recommendation" than to claim that all procurement analytics are fully production-ready.
- It is safer to say "driver location monitoring is supported through `driver_locations`" than to claim a fully continuous live GPS system across all driver workflows.
- If your figure only shows the main tables, you can mention `stg_client_master_data`, `stg_client_pickup_schedules`, `evaluation_criteria_versions`, `ahp_pairwise_comparisons`, and `vendor_review_logs` as supporting tables in the narrative instead of forcing them into the main diagram explanation.
