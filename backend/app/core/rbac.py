ROLE_ALIASES = {
    "admin": "super_admin",
    "procurement": "procurement_staff",
}

ROLE_EQUIVALENTS = {
    "super_admin": {"super_admin", "admin"},
    "admin_operational": {"admin_operational"},
    "procurement_staff": {"procurement_staff", "procurement"},
    "driver": {"driver"},
    "vendor": {"vendor"},
    "customer": {"customer"},
}


def normalize_role(role: str | None) -> str | None:
    if not role:
        return None
    return ROLE_ALIASES.get(role, role)


def expand_role_aliases(role: str | None) -> set[str]:
    normalized_role = normalize_role(role)
    if not normalized_role:
        return set()
    return set(ROLE_EQUIVALENTS.get(normalized_role, {normalized_role}))


def get_assigned_role(user: dict | None) -> str | None:
    if not user:
        return None
    return normalize_role(user.get("role"))


def get_effective_role(user: dict | None) -> str | None:
    if not user:
        return None
    return normalize_role(user.get("role") or user.get("requested_role"))


def has_assigned_role(user: dict | None, *roles: str) -> bool:
    assigned_role = get_assigned_role(user)
    return assigned_role in {normalize_role(role) for role in roles}


def has_effective_role(user: dict | None, *roles: str) -> bool:
    effective_role = get_effective_role(user)
    return effective_role in {normalize_role(role) for role in roles}
