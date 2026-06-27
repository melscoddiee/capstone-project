# Tier 1 Evidence Anchor — Distribution Summary

**Source:** Copy of Database Vendor Logistik (1).xlsx / Sheet1
**Sample size (n):** 16 vendors

> This subset has complete operational data (capability, service type, location, and waste permit status) and is used as the anchor distribution for hybrid dataset enrichment.

## Capability (proportion of vendors with each vehicle type)

- **CDD**: 56.2%
- **PICKUP**: 37.5%
- **CDE**: 37.5%
- **TRONTON**: 37.5%
- **FUSO**: 25.0%
- **DUMPTRUCK**: 18.8%
- **OTHER_VEHICLE**: 0.0%

## Service Type

- **RWM**: 43.8%
- **Trading**: 31.2%
- **Trading & RWM**: 25.0%

## Vendor Status

- **Mitra**: 50.0%
- **Potensial**: 50.0%

## Geographic Distribution

- **Jakarta**: 50.0%
- **Bekasi**: 31.2%
- **Bogor**: 6.2%
- **Depok**: 6.2%
- **Tangerang**: 6.2%

## Compliance

- **Waste Permit (DLH)**: 30.8% (based on 13 vendors with field filled)

## How this is used

These proportions seed the hybrid generator's probabilistic sampling. For every vendor in the larger identity pool (Tier 2, n~1,147), capability fields are sampled from this distribution **conditional on service type** so that the synthetic enrichment preserves the structure observed in evidence data.
