import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"

import CompanyForm from "./CompanyForm"
import {
  clearVendorToken,
  createCompany,
  getCompany,
  getProfile,
  getVendorToken,
} from "../../services/vendorService"
import "./vendor.css"

export default function VendorDashboard() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [submittingCompany, setSubmittingCompany] = useState(false)
  const [error, setError] = useState("")
  const [vendor, setVendor] = useState(null)
  const [company, setCompany] = useState(null)

  useEffect(() => {
    document.body.classList.add("vendor-auth-body")

    const token = getVendorToken()
    if (!token) {
      navigate("/vendor/login")
      return () => {
        document.body.classList.remove("vendor-auth-body")
      }
    }

    let isMounted = true

    async function loadDashboard() {
      setLoading(true)
      setError("")

      try {
        const [vendorData, companyData] = await Promise.all([
          getProfile(token),
          getCompany(token),
        ])

        if (!isMounted) {
          return
        }

        setVendor(vendorData)
        setCompany(companyData)
      } catch (loadError) {
        if (!isMounted) {
          return
        }

        const nextMessage =
          loadError.message === "Something went wrong. Please try again."
            ? ""
            : loadError.message

        setError(nextMessage)

        if (loadError.message.toLowerCase().includes("token")) {
          clearVendorToken()
          navigate("/vendor/login")
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    loadDashboard()

    return () => {
      isMounted = false
      document.body.classList.remove("vendor-auth-body")
    }
  }, [navigate])

  async function handleCreateCompany(data) {
    const token = getVendorToken()
    if (!token) {
      clearVendorToken()
      navigate("/vendor/login")
      throw new Error("Session expired. Please log in again.")
    }

    setSubmittingCompany(true)
    setError("")

    try {
      const companyData = await createCompany(token, data)
      setCompany(companyData)
      return companyData
    } catch (submitError) {
      setError(submitError.message)
      throw submitError
    } finally {
      setSubmittingCompany(false)
    }
  }

  function handleLogout() {
    clearVendorToken()
    navigate("/vendor/login")
  }

  return (
    <main className="vendor-dashboard">
      <section className="vendor-dashboard__hero">
        <div>
          <span className="vendor-eyebrow">Vendor Workspace</span>
          <h1>Operational dashboard</h1>
          <p>View your vendor account, manage company details, and keep onboarding on track.</p>
        </div>

        <button className="vendor-button vendor-button--ghost" type="button" onClick={handleLogout}>
          Logout
        </button>
      </section>

      {loading ? (
        <div className="vendor-state-card">
          <div className="vendor-spinner" />
          <p>Loading your vendor dashboard...</p>
        </div>
      ) : (
        <div className="vendor-dashboard__grid">
          <section className="vendor-panel">
            <h2>Vendor Profile</h2>
            {vendor ? (
              <dl className="vendor-details">
                <div>
                  <dt>Name</dt>
                  <dd>{vendor.name}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{vendor.email}</dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{vendor.phone}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{vendor.is_active ? "Active" : "Inactive"}</dd>
                </div>
              </dl>
            ) : (
              <p className="vendor-feedback vendor-feedback--error">Vendor profile could not be loaded.</p>
            )}
          </section>

          <section className="vendor-panel">
            <h2>Company</h2>
            {company ? (
              <dl className="vendor-details">
                <div>
                  <dt>Company Name</dt>
                  <dd>{company.company_name}</dd>
                </div>
                <div>
                  <dt>Address</dt>
                  <dd>{company.address}</dd>
                </div>
                <div>
                  <dt>City</dt>
                  <dd>{company.city}</dd>
                </div>
              </dl>
            ) : (
              <CompanyForm onSubmit={handleCreateCompany} submitting={submittingCompany} />
            )}
          </section>
        </div>
      )}

      {error ? <p className="vendor-feedback vendor-feedback--error">{error}</p> : null}
    </main>
  )
}
