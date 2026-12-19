"""SDK oficial em Python para a API REST e gRPC do wflow (Vertiice)."""

from __future__ import annotations

from . import webhooks
from ._version import __version__
from .client import AsyncWflow, Wflow
from .errors import (
    FieldError,
    WflowApiError,
    WflowAuthenticationError,
    WflowConflictError,
    WflowError,
    WflowNetworkError,
    WflowNotFoundError,
    WflowPermissionError,
    WflowRateLimitError,
    WflowSignatureError,
    WflowValidationError,
)
from .webhooks import Webhooks, construct_event, verify_signature

__all__ = [
    "__version__",
    "Wflow",
    "AsyncWflow",
    "Webhooks",
    "webhooks",
    "verify_signature",
    "construct_event",
    "FieldError",
    "WflowError",
    "WflowApiError",
    "WflowAuthenticationError",
    "WflowPermissionError",
    "WflowNotFoundError",
    "WflowConflictError",
    "WflowValidationError",
    "WflowRateLimitError",
    "WflowNetworkError",
    "WflowSignatureError",
]
