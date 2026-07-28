-- Keep the route-facing pickup-node identity separate from customer identity.
-- Migration 031 previously copied customer names into node_name. Restore only
-- rows whose current node_name still matches an authoritative customer source,
-- so intentionally customized operational node names remain untouched.

update public.pickup_nodes as node
set node_name = concat('Pickup Node ', node.node_code)
from public.service_applications as application
where application.pickup_node_id = node.id
  and lower(trim(node.node_name)) = lower(trim(
      coalesce(nullif(application.business_name, ''), application.customer_name)
  ));
update public.pickup_nodes as node
set node_name = concat('Pickup Node ', node.node_code)
from public.pickup_node_metadata as metadata
where metadata.pickup_node_id = node.id
  and lower(trim(node.node_name)) = lower(trim(
      coalesce(
          nullif(metadata.raw_master_payload_json ->> 'customer_name', ''),
          nullif(metadata.raw_master_payload_json ->> 'Nama', ''),
          nullif(metadata.raw_master_payload_json ->> 'nama', ''),
          nullif(metadata.raw_master_payload_json ->> 'name', ''),
          nullif(metadata.raw_master_payload_json ->> 'Name', '')
      )
  ));
