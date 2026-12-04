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


def test_every_country_has_constituency_and_tenancy_parity():
    from app.core.jurisdictions import get_jurisdiction, list_jurisdictions

    # UK alias normalizes cleanly to GB
    assert get_jurisdiction("UK").code == "GB"

    all_countries = list_jurisdictions()
    assert len(all_countries) > 150
    for item in all_countries:
        prof = get_jurisdiction(item["code"])
        assert prof.code == item["code"]
        assert prof.constituency_level
        assert prof.governing_authority
        assert prof.subnational_note
        assert prof.legal_framework_short
        assert prof.default_timezone
        assert prof.default_currency
        assert len(prof.emergency_contacts) >= 1
        assert len(prof.official_portals) >= 1

        officer = user(prof.code)
        own_case = case(prof.code)
        assert can_access_case(officer, own_case)
        if prof.code != "GLOBAL":
            other = "SG" if prof.code != "SG" else "GB"
            assert not can_access_case(officer, case(other))
            assert can_access_case(officer, case(other, shared=[prof.code]))
