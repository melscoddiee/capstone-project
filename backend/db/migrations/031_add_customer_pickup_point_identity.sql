-- Add structured pickup-point identity data for new customer onboarding.
-- Columns remain nullable at database level so historical registrations keep
-- working; the API requires them for every newly submitted registration.

alter table public.service_applications
    add column if not exists house_number text,
    add column if not exists waste_placement_instruction text,
    add column if not exists pickup_point_photo_url text;

alter table public.pickup_nodes
    add column if not exists house_number text,
    add column if not exists customer_phone text,
    add column if not exists address_note text,
    add column if not exists waste_placement_instruction text,
    add column if not exists pickup_point_photo_url text;

comment on column public.service_applications.house_number is
    'House/building number supplied by the customer for pickup-point verification.';
comment on column public.service_applications.address_note is
    'Required visual landmark such as gate colour or nearby building for new registrations.';
comment on column public.service_applications.waste_placement_instruction is
    'Customer instruction describing exactly where waste will be placed for collection.';
comment on column public.service_applications.pickup_point_photo_url is
    'Private storage reference for the customer-provided front-of-house or pickup-point photo.';

comment on column public.pickup_nodes.pickup_point_photo_url is
    'Private customer reference photo copied from service onboarding for operational use.';
comment on column public.pickup_nodes.customer_phone is
    'Customer WhatsApp/contact number available to assigned drivers for pickup coordination.';

-- Customer-portal applications are the authoritative source for customer
-- identity. This also repairs nodes created before customer_phone existed.
update public.pickup_nodes as node
set node_name = coalesce(nullif(trim(application.business_name), ''), application.customer_name),
    customer_phone = coalesce(nullif(trim(node.customer_phone), ''), application.phone)
from public.service_applications as application
where application.pickup_node_id = node.id
  and (
      node.node_name ~* '^Pickup Node '
      or nullif(trim(node.customer_phone), '') is null
  );

-- Imported master nodes store the real customer name in raw metadata even
-- though their operational node_name was originally generated as
-- "Pickup Node ND-...". Use that name when no portal application is linked.
update public.pickup_nodes as node
set node_name = coalesce(
        nullif(trim(metadata.raw_master_payload_json ->> 'customer_name'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'Nama'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'nama'), ''),
        node.node_name
    )
from public.pickup_node_metadata as metadata
where metadata.pickup_node_id = node.id
  and node.node_name ~* '^Pickup Node ';

-- Existing metadata may also contain a contact number. Backfill all common
-- source-column spellings without inventing a phone when the source has none.
update public.pickup_nodes as node
set customer_phone = coalesce(
        nullif(trim(metadata.raw_master_payload_json ->> 'phone'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'Phone'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'phone_number'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'whatsapp'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'WhatsApp'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'No HP'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'No. HP'), ''),
        nullif(trim(metadata.raw_master_payload_json ->> 'Nomor HP'), '')
    )
from public.pickup_node_metadata as metadata
where metadata.pickup_node_id = node.id
  and nullif(trim(node.customer_phone), '') is null
  and coalesce(
      nullif(trim(metadata.raw_master_payload_json ->> 'phone'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'Phone'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'phone_number'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'whatsapp'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'WhatsApp'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'No HP'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'No. HP'), ''),
      nullif(trim(metadata.raw_master_payload_json ->> 'Nomor HP'), '')
  ) is not null;
