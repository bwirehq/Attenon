"""Focused policy tests; no network, camera, or Supabase connection needed."""
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from fastapi import HTTPException

from app.services.attendance_policy import require_open_session, require_role


def expiry(delta):
    return (datetime.now(timezone.utc) + delta).isoformat()


def test_open_session():
    require_open_session({"is_active": True, "expires_at": expiry(timedelta(minutes=5))})


@pytest.mark.parametrize("session", [
    {"is_active": False, "expires_at": "2099-01-01T00:00:00Z"},
    {"is_active": True},
    {"is_active": True, "expires_at": None},
    {"is_active": True, "expires_at": "not-a-date"},
    {"is_active": True, "expires_at": "2000-01-01T00:00:00Z"},
])
def test_invalid_sessions_are_rejected(session):
    with pytest.raises(HTTPException) as error:
        require_open_session(session)
    assert error.value.status_code == 400


@pytest.mark.parametrize("role", ["student", "instructor"])
def test_expected_role(role):
    client = MagicMock()
    query = client.table.return_value.select.return_value.eq.return_value.limit.return_value
    query.execute.return_value = SimpleNamespace(data=[{"role": role}])
    require_role(client, "test-user", role)


@pytest.mark.parametrize("data", [[], [{"role": "student"}]])
def test_unassigned_role_is_rejected(data):
    client = MagicMock()
    query = client.table.return_value.select.return_value.eq.return_value.limit.return_value
    query.execute.return_value = SimpleNamespace(data=data)
    with pytest.raises(HTTPException) as error:
        require_role(client, "test-user", "instructor")
    assert error.value.status_code == 403


def test_missing_identity_does_not_query_database():
    client = MagicMock()
    with pytest.raises(HTTPException) as error:
        require_role(client, "", "student")
    assert error.value.status_code == 401
    client.table.assert_not_called()
