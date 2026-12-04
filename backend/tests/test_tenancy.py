"""Jurisdiction tenancy rules (pure logic — no database needed)."""
from types import SimpleNamespace as NS

from app.core.tenancy import can_access_case, can_access_jurisdiction, is_global, norm


def user(code, role="investigator"):
    return NS(jurisdiction_code=code, role=role)


def case(code, shared=None):
    return NS(jurisdiction_code=code, shared_with=shared or [])


def test_norm_defaults_to_global():
    assert norm(None) == "GLOBAL" and norm(" sg ") == "SG"


def test_national_officer_sees_only_own_country():
    sg = user("SG")
    assert can_access_case(sg, case("SG"))
    assert not can_access_case(sg, case("IN"))


def test_referral_grants_access_to_target_country_only():
    c = case("SG", shared=["IN"])
    assert can_access_case(user("IN"), c)
    assert not can_access_case(user("US"), c)


def test_global_desk_and_admin_see_everything():
    assert is_global(user("GLOBAL")) and is_global(user("SG", role="admin"))
    assert can_access_case(user("GLOBAL"), case("BR"))
    assert can_access_jurisdiction(user("SG", role="admin"), "BR")


def test_sealed_report_routing_by_country():
    assert can_access_jurisdiction(user("GB"), "GB")
    assert not can_access_jurisdiction(user("GB"), "SG")
