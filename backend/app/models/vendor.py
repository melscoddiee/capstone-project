from datetime import datetime
import uuid

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import declarative_base, relationship


Base = declarative_base()


class Vendor(Base):
    __tablename__ = "vendors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String(36), unique=True, index=True, nullable=True)
    name = Column(String(255), nullable=False)
    status = Column(String(20), nullable=False, default="pending", server_default="pending")
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    phone = Column(String(50), nullable=False)
    company_name = Column(String(255), nullable=True)
    contact_person = Column(String(255), nullable=True)
    address = Column(Text, nullable=True)
    business_type = Column(String(100), nullable=True)
    tax_number = Column(String(100), nullable=True)
    certification_details = Column(Text, nullable=True)
    project_history = Column(Text, nullable=True)
    review_note = Column(Text, nullable=True)
    reviewed_by = Column(String(36), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default="true")
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    company = relationship(
        "Company",
        back_populates="vendor",
        uselist=False,
        cascade="all, delete-orphan",
    )
    capability = relationship(
        "VendorCapability",
        back_populates="vendor",
        uselist=False,
        cascade="all, delete-orphan",
    )
    documents = relationship(
        "VendorDocument",
        back_populates="vendor",
        cascade="all, delete-orphan",
    )


class Company(Base):
    __tablename__ = "companies"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vendor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    company_name = Column(String(255), nullable=False)
    address = Column(Text, nullable=False)
    city = Column(String(100), nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    vendor = relationship("Vendor", back_populates="company")


class VendorCapability(Base):
    __tablename__ = "vendor_capability"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vendor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    vehicle_type = Column(Text, nullable=False)
    service_type = Column(Text, nullable=False)
    capacity_unit = Column(String(100), nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    vendor = relationship("Vendor", back_populates="capability")


class VendorDocument(Base):
    __tablename__ = "vendor_documents"
    __table_args__ = (
        UniqueConstraint("vendor_id", "document_type", name="uq_vendor_documents_vendor_id_document_type"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    vendor_id = Column(
        UUID(as_uuid=True),
        ForeignKey("vendors.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    document_type = Column(String(20), nullable=False)
    file_url = Column(Text, nullable=False)
    status = Column(String(20), nullable=False, default="pending", server_default="pending")
    evidence_status = Column(String(30), nullable=True)
    reject_reason = Column(Text, nullable=True)
    expiry_date = Column(DateTime, nullable=True)
    resubmission_count = Column(Integer, nullable=False, default=0, server_default="0")
    reviewed_by = Column(String(36), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    vendor = relationship("Vendor", back_populates="documents")
