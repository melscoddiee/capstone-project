const routeOptimizationEn = {
  "route_opt.title": "Route Optimization",
  "route_opt.subtitle":
    "Prepare a single service date, review operational readiness, then generate cluster and route outputs for dispatch review.",
  "route_opt.summary_intro":
    "Use this workspace to confirm the service date, review map distribution, and finalize route output without losing operational context.",
  "route_opt.summary_date": "Date",
  "route_opt.summary_run": "Run",
  "route_opt.summary_waiting": "Waiting",
  "route_opt.summary_routes": "Routes",
  "route_opt.workflow_title": "Workflow",
  "route_opt.workflow_subtitle":
    "Select the service date first, then complete the operational steps in sequence before reviewing the map and final outputs.",
  "route_opt.current_run": "Current Run",
  "route_opt.no_active_run": "No active run",
  "route_opt.scheduler": "Scheduler",
  "route_opt.syncing": "Synchronizing the pickup batch, active run, and latest map summary.",
  "route_opt.loading_saved_title": "Loading saved result",
  "route_opt.loading_saved_description":
    "The system is checking whether this service date already has cluster and route outputs.",
  "route_opt.loading_saved_short": "Loading saved cluster and route results for this date...",
  "route_opt.batch_ready": "Batch ready for clustering.",
  "route_opt.load_run_for_date_error":
    "Failed to load the saved optimization run for the selected service date.",
  "route_opt.step_service_date": "Step 1",
  "route_opt.select_service_date": "Select Service Date",
  "route_opt.select_service_date_help":
    "Choose the service date so the system can load the pickup batch that will be used for clustering.",
  "route_opt.step_validate": "Step 2",
  "route_opt.validate_batch": "Validate Batch",
  "route_opt.validate_desc":
    "Confirm any remaining draft pickup jobs before they enter the optimization workflow.",
  "route_opt.validated": "Validated",
  "route_opt.validated_hint": "{draftCount} draft jobs remaining",
  "route_opt.step_generate": "Step 2",
  "route_opt.step_generate_with_validate": "Step 3",
  "route_opt.generate_clusters": "Generate Clusters",
  "route_opt.generate_desc":
    "Group waiting pickup jobs into operational clusters that are ready for map review and routing.",
  "route_opt.waiting_jobs": "Waiting Jobs",
  "route_opt.waiting_hint": "Ready to clustering",
  "route_opt.step_optimize": "Step 3",
  "route_opt.step_optimize_with_validate": "Step 4",
  "route_opt.run_optimization": "Optimize Routes",
  "route_opt.rerun_optimization": "Optimize Routes Again",
  "route_opt.optimization_complete": "Optimization Complete",
  "route_opt.optimize_desc":
    "Finalize the route order after the cluster output has been reviewed and confirmed.",
  "route_opt.routes_ready": "Routes Ready",
  "route_opt.not_optimized": "Not optimized yet",
  "route_opt.map_title": "Map View",
  "route_opt.map_subtitle":
    "Use the map to review pickup distribution and cluster placement before moving to detailed results.",
  "route_opt.map_pickup_points": "Pickup points",
  "route_opt.map_cluster_centroids": "Cluster centroids",
  "route_opt.map_help":
    "Use scroll, pinch, or double-click to zoom. The map now preserves your zoom level until the underlying data changes.",
  "route_opt.preview_title": "Pickup Batch Preview",
  "route_opt.preview_subtitle":
    "A concise preview of the source batch before you continue to the map and final operational outputs.",
  "route_opt.preview_jobs_count": "{count} jobs",
  "route_opt.preview_empty": "No pickup jobs are available for the selected service date.",
  "route_opt.preview_more":
    "Showing the first {count} records. The complete table remains available in Pickup Batch Review.",
  "route_opt.output_snapshot": "Output Snapshot",
  "route_opt.output_snapshot_help":
    "The primary cluster and route outputs remain available in the main result tables below the map.",
  "route_opt.refresh_run": "Refresh Run",
  "route_opt.reset_batch": "Reset Batch",
  "route_opt.cluster_result_title": "Cluster Result",
  "route_opt.cluster_result_subtitle":
    "Primary output from cluster generation. Review capacity balance and adjust assignments directly from this table.",
  "route_opt.quick_action_label": "Quick action",
  "route_opt.cluster_next_action_title": "Ready to continue to routing",
  "route_opt.cluster_next_action_desc":
    "Review the cluster table, then continue when the assignments look right.",
  "route_opt.cluster_processing_queued_title": "Cluster job is queued",
  "route_opt.cluster_processing_queued_description":
    "The cluster request has been submitted to the worker queue. The result table will update automatically as soon as processing starts.",
  "route_opt.cluster_processing_title": "Cluster generation is in progress",
  "route_opt.cluster_processing_description":
    "Pickup jobs are currently being grouped into operational clusters. This result table will fill automatically when processing finishes.",
  "route_opt.cluster_empty":
    "Generate clusters first to review operational grouping and capacity balance.",
  "route_opt.route_result_title": "Route Result",
  "route_opt.route_result_subtitle":
    "Primary route output for dispatch review after optimization has completed.",
  "route_opt.route_next_action_title": "Ready to review on map",
  "route_opt.route_next_action_desc":
    "Open a route detail from the table to inspect the path on the map.",
  "route_opt.view_first_route_map": "Open First Route",
  "route_opt.route_processing_title": "Route optimization is in progress",
  "route_opt.route_processing_description":
    "The GA engine is currently calculating route order, distance, and fuel estimates. This table will update automatically when the final route output is ready.",
  "route_opt.route_empty":
    "Run route optimization to review the finalized route output.",
  "route_opt.pickup_review_title": "Pickup Batch Review",
  "route_opt.pickup_review_subtitle":
    "Source pickup data remains available below for audit and cross-checking.",
  "route_opt.selected_service_date": "Selected Service Date",
  "route_opt.batch_health": "Batch Health",
  "route_opt.batch_health_value": "{validated}/{total} validated",
  "route_opt.pickup_empty": "No pickup jobs found for this service date.",
  "route_opt.job": "Job",
  "route_opt.job_code": "Job Code",
  "route_opt.node": "Node",
  "route_opt.area": "Area",
  "route_opt.bags": "Bags",
  "route_opt.request": "Request",
  "route_opt.optimization": "Optimization",
  "route_opt.cluster": "Cluster",
  "route_opt.total_jobs": "Total Jobs",
  "route_opt.vehicle": "Vehicle",
  "route_opt.capacity": "Capacity",
  "route_opt.status": "Status",
  "route_opt.action": "Action",
  "route_opt.route": "Route",
  "route_opt.distance": "Distance",
  "route_opt.time": "Time",
  "route_opt.fuel": "Fuel",
  "route_opt.adjust_cluster": "Adjust",
  "route_opt.view_detail": "View Detail",
  "route_opt.adjust_title": "Adjust Cluster",
  "route_opt.adjust_subtitle":
    "Review capacity distribution and apply an operational adjustment before final routing.",
  "route_opt.capacity_review":
    "Capacity review for {clusterCode}: {bagCount} bags assigned, estimated load {capacityUsage}%, vehicle {vehicleCode}.",
  "route_opt.reassign_vehicle": "Reassign Vehicle",
  "route_opt.reassign_vehicle_desc":
    "Choose a vehicle from the generated cluster result so you do not need to type the code manually.",
  "route_opt.select_vehicle": "Select Vehicle",
  "route_opt.vehicle_option_current": "{vehicleCode} - current in this cluster",
  "route_opt.vehicle_option_available": "{vehicleCode} - available",
  "route_opt.vehicle_option_assigned": "{vehicleCode} - from {clusterCode}",
  "route_opt.selected_vehicle_summary": "Selected vehicle",
  "route_opt.reassign_vehicle_swap_hint":
    "{vehicleCode} is currently assigned to {clusterCode}. Saving this adjustment will swap the vehicle between both clusters.",
  "route_opt.reassign_vehicle_available_hint":
    "{vehicleCode} will be assigned to this cluster.",
  "route_opt.vehicle_placeholder": "Enter vehicle code, e.g. TRK-04",
  "route_opt.split_cluster": "Split Cluster",
  "route_opt.split_cluster_desc":
    "Create two operational clusters. The system will keep the current vehicle on one split and assign the best spare active vehicle to the other.",
  "route_opt.split_cluster_blocked":
    "This cluster needs at least 2 jobs before it can be split.",
  "route_opt.split_cluster_summary": "How split works",
  "route_opt.split_cluster_summary_desc":
    "This action creates one additional cluster, redistributes the jobs, and clears the existing route result so optimization can be rerun with the new cluster structure.",
  "route_opt.select_split_label_a": "Select Split Label A",
  "route_opt.select_split_label_b": "Select Split Label B",
  "route_opt.split_label_a": "Split label A",
  "route_opt.split_label_b": "Split label B",
  "route_opt.reason_placeholder": "Optional note for the adjustment log",
  "route_opt.apply_adjustment": "Apply Adjustment",
  "route_opt.load_error_retry":
    "The backend is temporarily unavailable. The most recent data is still shown. Please try refreshing again.",
  "route_opt.load_error_initial": "Failed to load route optimization data.",
  "route_opt.error_select_service_date_generate":
    "Select a service date before starting cluster generation.",
  "route_opt.error_no_waiting_jobs":
    "No waiting pickup jobs are available for the selected service date.",
  "route_opt.success_generate_started":
    "Cluster generation has started for {count} pickup jobs. The page will refresh automatically.",
  "route_opt.error_failed_generate": "Failed to generate clusters.",
  "route_opt.error_generate_first":
    "Generate clusters before running route optimization.",
  "route_opt.success_optimization_started":
    "Route optimization has started. This run will keep refreshing until the final result is ready.",
  "route_opt.error_failed_optimization": "Failed to run route optimization.",
  "route_opt.error_adjust_before_rerun":
    "This run is already complete. Adjust a cluster before optimizing routes again.",
  "route_opt.error_run_not_ready":
    "The current run is not ready for route optimization.",
  "route_opt.error_failed_refresh": "Failed to refresh the current optimization run.",
  "route_opt.error_select_service_date_reset":
    "Select a service date before resetting the batch.",
  "route_opt.confirm_reset_batch":
    "Reset pickup jobs for {serviceDate} to waiting and close the current optimization run? Previous results remain available in history.",
  "route_opt.success_reset_batch":
    "{count} pickup jobs were reset to waiting for {serviceDate}. Generate clusters to start a new run.",
  "route_opt.reset_reason_label": "Reset reason",
  "route_opt.reset_reason_placeholder":
    "Explain why this batch must be optimized again",
  "route_opt.reset_reason_required": "A reset reason is required.",
  "route_opt.error_failed_reset": "Failed to reset the pickup batch.",
  "route_opt.error_select_service_date_validate":
    "Select a service date before validating the batch.",
  "route_opt.error_all_validated":
    "All pickup jobs in this batch are already validated.",
  "route_opt.confirm_validate_batch":
    "Validate all draft pickup jobs for {serviceDate} so the batch is ready for operations review?",
  "route_opt.success_validate_batch":
    "{count} pickup jobs were updated to validated for {serviceDate}.",
  "route_opt.error_failed_validate": "Failed to validate the pickup batch.",
  "route_opt.success_adjust_applied":
    "The adjustment has been applied to {clusterCode}.",
  "route_opt.error_failed_adjust": "Failed to adjust the cluster.",
}

export default routeOptimizationEn
