import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { ethers } from 'ethers'
import { CONTRACT_ADDRESS } from './utils/constants'
import { ABI } from './utils/abi'
import './App.css'

// ─── Constants ────────────────────────────────────────────────────────────────
const VALID_CHAIN_IDS = [31337]
const SEV_CLASS = (s) => s >= 7 ? 'sev-high' : s >= 4 ? 'sev-med' : 'sev-low'
const TRUNCATE  = (addr) => `${addr.slice(0, 6)}…${addr.slice(-4)}`

// ─── Logo SVG ─────────────────────────────────────────────────────────────────
function LogoIcon({ size = 40 }) {
  return (
    <svg
      className="logo-svg"
      width={size}
      height={Math.round(size * 1.1)}
      viewBox="0 0 40 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M20 2L4 9.5V22C4 31.8 11.1 40.6 20 43C28.9 40.6 36 31.8 36 22V9.5L20 2Z"
        fill="rgba(0,255,136,0.07)"
        stroke="#00ff88"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="15" cy="19" r="4.5" fill="none" stroke="#00ff88" strokeWidth="1.5" />
      <circle cx="25" cy="27" r="4.5" fill="none" stroke="#00ff88" strokeWidth="1.5" />
      <line x1="18.7" y1="22.2" x2="21.3" y2="24.8" stroke="#00ff88" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}

// ─── Empty-state shield ───────────────────────────────────────────────────────
function EmptyShield() {
  return (
    <svg width="72" height="80" viewBox="0 0 72 80" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M36 4L8 17V40C8 57.6 20.4 74 36 78C51.6 74 64 57.6 64 40V17L36 4Z"
        fill="rgba(0,255,136,0.04)"
        stroke="rgba(0,255,136,0.2)"
        strokeWidth="1.5"
      />
      <text x="36" y="50" textAnchor="middle" fill="rgba(0,255,136,0.3)" fontSize="28"
            fontFamily="monospace" fontWeight="bold">?</text>
    </svg>
  )
}

// ─── Spinner ──────────────────────────────────────────────────────────────────
function Spinner() {
  return <span className="spinner" aria-hidden="true" />
}

// ─── App ──────────────────────────────────────────────────────────────────────
function App() {
  // Wallet / chain
  const [account,      setAccount]      = useState(null)
  const [chainId,      setChainId]      = useState(null)
  const [contract,     setContract]     = useState(null)
  const [wrongNetwork, setWrongNetwork] = useState(false)

  // Reputation + pulse
  const [reputation, setReputation] = useState(0)
  const prevRepRef                  = useRef(0)
  const [repPulse, setRepPulse]     = useState(false)

  // Chain data
  const [threats,  setThreats]  = useState([])
  const [orgCache, setOrgCache] = useState(new Map())   // addr → { name, orgType, isRegistered, reputation }
  const [votedIds, setVotedIds] = useState(new Set())

  // UI
  const [txPending,  setTxPending]  = useState(false)
  const [statusMsg,  setStatusMsg]  = useState(null)    // { text, error }
  const [toast,      setToast]      = useState(null)    // { text, id }

  // Org registration modal
  const [showOrgModal,    setShowOrgModal]    = useState(false)
  const [orgName,         setOrgName]         = useState('')
  const [orgType,         setOrgType]         = useState('Enterprise')
  const [orgModalPending, setOrgModalPending] = useState(false)

  // Submit form
  const [threatType,       setThreatType]       = useState('IP')
  const [indicator,        setIndicator]        = useState('')
  const [indicatorError,   setIndicatorError]   = useState('')
  const [description,      setDescription]      = useState('')
  const [descriptionError, setDescriptionError] = useState('')
  const [severity,         setSeverity]         = useState(5)

  // Filters
  const [searchTerm,     setSearchTerm]     = useState('')
  const [typeFilter,     setTypeFilter]     = useState('All')
  const [severityFilter, setSeverityFilter] = useState('All')

  // ── Notification helpers ───────────────────────────────────────────────────
  const showStatus = useCallback((text, isError = false) => {
    setStatusMsg({ text, error: isError })
    setTimeout(() => setStatusMsg(null), 5000)
  }, [])

  const showToast = useCallback((text) => {
    const id = Date.now()
    setToast({ text, id })
    setTimeout(() => setToast(prev => prev?.id === id ? null : prev), 4000)
  }, [])

  // ── Reputation pulse ───────────────────────────────────────────────────────
  useEffect(() => {
    if (reputation > prevRepRef.current) {
      setRepPulse(true)
      const t = setTimeout(() => setRepPulse(false), 1200)
      return () => clearTimeout(t)
    }
    prevRepRef.current = reputation
  }, [reputation])

  // ── Org + rep batch fetcher ────────────────────────────────────────────────
  const fetchOrgAndRep = useCallback(async (_contract, addresses) => {
    const unique = [...new Set(addresses.map(a => a.toLowerCase()))]
    const results = await Promise.allSettled(
      unique.map(async addr => {
        const [org, rep] = await Promise.all([
          _contract.getOrganization(addr),
          _contract.getReputation(addr),
        ])
        return { addr, name: org.name, orgType: org.orgType, isRegistered: org.isRegistered, reputation: Number(rep) }
      })
    )
    setOrgCache(prev => {
      const next = new Map(prev)
      results.forEach(r => { if (r.status === 'fulfilled') next.set(r.value.addr, r.value) })
      return next
    })
  }, [])

  // ── Full data refresh ──────────────────────────────────────────────────────
  const refresh = useCallback(async (_contract, _account) => {
    try {
      const raw = await _contract.getAllThreats()
      const mapped = raw.map(t => ({
        id:          t.id.toString(),
        submitter:   t.submitter,
        threatType:  t.threatType,
        indicator:   t.indicator,
        description: t.description,
        severity:    Number(t.severity),
        timestamp:   new Date(Number(t.timestamp) * 1000).toLocaleString(),
        upvotes:     t.upvotes.toString(),
        downvotes:   t.downvotes.toString(),
      }))
      setThreats(mapped)

      // voted-status
      const voted = new Set()
      await Promise.allSettled(
        mapped.map(async t => {
          const has = await _contract.hasVoted(t.id, _account)
          if (has) voted.add(t.id)
        })
      )
      setVotedIds(voted)

      // org info for all submitters
      if (mapped.length > 0) await fetchOrgAndRep(_contract, mapped.map(t => t.submitter))

      // own reputation
      const rep = await _contract.getReputation(_account)
      setReputation(Number(rep))
    } catch (err) {
      console.error('refresh error:', err)
    }
  }, [fetchOrgAndRep])

  useEffect(() => {
    if (contract && account) refresh(contract, account)
  }, [contract, account, refresh])

  // ── Wallet initializer (shared by connect + accountsChanged) ──────────────
  const initWallet = useCallback(async (addr) => {
    const provider = new ethers.BrowserProvider(window.ethereum)
    const network  = await provider.getNetwork()
    const cId      = Number(network.chainId)
    setChainId(cId)
    setAccount(addr)

    const valid = VALID_CHAIN_IDS.includes(cId)
    setWrongNetwork(!valid)
    if (!valid) return

    const signer    = await provider.getSigner()
    const _contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer)
    setContract(_contract)

    try {
      const org = await _contract.getOrganization(addr)
      if (!org.isRegistered) setShowOrgModal(true)
    } catch { /* skip if node not running */ }
  }, [])

  // ── MetaMask event listeners ───────────────────────────────────────────────
  useEffect(() => {
    if (!window.ethereum) return
    const onAccountsChanged = (accounts) => {
      if (accounts.length === 0) {
        setAccount(null); setContract(null); setThreats([])
        setReputation(0); setChainId(null); setWrongNetwork(false); setShowOrgModal(false)
      } else {
        initWallet(accounts[0]).catch(console.error)
      }
    }
    const onChainChanged = () => window.location.reload()
    window.ethereum.on('accountsChanged', onAccountsChanged)
    window.ethereum.on('chainChanged',    onChainChanged)
    return () => {
      window.ethereum.removeListener('accountsChanged', onAccountsChanged)
      window.ethereum.removeListener('chainChanged',    onChainChanged)
    }
  }, [initWallet])

  // ── Connect wallet ─────────────────────────────────────────────────────────
  const connectWallet = async () => {
    if (!window.ethereum) { showStatus('MetaMask not detected — please install it.', true); return }
    try {
      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' })
      await initWallet(accounts[0])
    } catch (err) {
      showStatus('Connection failed: ' + (err.message || err), true)
    }
  }

  // ── Register organization ──────────────────────────────────────────────────
  const registerOrg = async (e) => {
    e.preventDefault()
    if (!contract) return
    try {
      setOrgModalPending(true)
      showStatus('Registering organization — confirm in MetaMask…')
      const tx = await contract.registerOrganization(orgName.trim(), orgType)
      await tx.wait()
      setShowOrgModal(false)
      await refresh(contract, account)
      showToast('✓ Organization registered successfully!')
    } catch (err) {
      showStatus('Registration failed: ' + (err.reason || err.message), true)
    } finally {
      setOrgModalPending(false)
    }
  }

  // ── Submit threat ──────────────────────────────────────────────────────────
  const submitThreat = async (e) => {
    e.preventDefault()
    let valid = true
    if (!indicator.trim())   { setIndicatorError('Indicator is required');   valid = false } else setIndicatorError('')
    if (!description.trim()) { setDescriptionError('Description is required'); valid = false } else setDescriptionError('')
    if (!valid) return
    if (!contract) return showStatus('Connect your wallet first.', true)

    try {
      setTxPending(true)
      showStatus('Confirm the transaction in MetaMask…')
      // Must match: keccak256(abi.encodePacked(_indicator, _description)) in the contract
      const metadataRef = ethers.solidityPackedKeccak256(
        ['string', 'string'],
        [indicator.trim(), description.trim()]
      )
      const tx = await contract.submitThreat(threatType, indicator.trim(), description.trim(), severity, metadataRef)
      showStatus('Transaction sent — awaiting confirmation…')
      const receipt = await tx.wait()

      let threatId = '?'
      try {
        for (const log of receipt.logs) {
          try {
            const parsed = contract.interface.parseLog(log)
            if (parsed?.name === 'ThreatSubmitted') { threatId = parsed.args[0].toString(); break }
          } catch { /* skip */ }
        }
      } catch { /* skip */ }

      setIndicator(''); setDescription(''); setSeverity(5)
      await refresh(contract, account)
      showToast(`✓ Threat #${threatId} submitted to chain`)
    } catch (err) {
      showStatus('Submission failed: ' + (err.reason || err.message || 'Unknown error'), true)
    } finally {
      setTxPending(false)
    }
  }

  // ── Vote ───────────────────────────────────────────────────────────────────
  const vote = async (threatId, upvote) => {
    if (!contract) return showStatus('Connect your wallet first.', true)
    try {
      setTxPending(true)
      showStatus('Confirm vote in MetaMask…')
      const tx = await contract.vote(threatId, upvote)
      showStatus('Vote sent — awaiting confirmation…')
      await tx.wait()
      await refresh(contract, account)
      showToast(upvote ? '✓ Upvoted! +5 rep to submitter.' : '✓ Downvoted.')
    } catch (err) {
      showStatus('Vote failed: ' + (err.reason || err.message), true)
    } finally {
      setTxPending(false)
    }
  }

  // ── Submitter display helper ───────────────────────────────────────────────
  const getSubmitterDisplay = (addr) => {
    const info = orgCache.get(addr.toLowerCase())
    const rep  = info?.reputation ?? 0
    const dotClass = rep > 20 ? 'dot-green' : rep >= 10 ? 'dot-yellow' : 'dot-grey'
    const name = info?.isRegistered ? info.name : TRUNCATE(addr)
    const isOrg = !!info?.isRegistered
    return { name, dotClass, isOrg }
  }

  // ── Client-side filtered feed ──────────────────────────────────────────────
  const filteredThreats = useMemo(() => {
    let r = [...threats].reverse()
    if (searchTerm) {
      const lo = searchTerm.toLowerCase()
      r = r.filter(t => t.indicator.toLowerCase().includes(lo) || t.description.toLowerCase().includes(lo))
    }
    if (typeFilter !== 'All') r = r.filter(t => t.threatType === typeFilter)
    if (severityFilter !== 'All') r = r.filter(t => {
      if (severityFilter === 'Low')    return t.severity <= 3
      if (severityFilter === 'Medium') return t.severity >= 4 && t.severity <= 6
      return t.severity >= 7
    })
    return r
  }, [threats, searchTerm, typeFilter, severityFilter])

  const isBlocked = wrongNetwork || !account

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="app">

      {/* ── HEADER ── */}
      <header className="header">
        <div className="header-left">
          <LogoIcon />
          <div>
            <h1 className="logo-title">
              <span className="logo-cti">CTI</span><span className="logo-chain">Chain</span>
            </h1>
            <p className="logo-sub">Decentralized Cyber Threat Intelligence</p>
          </div>
        </div>
        <div className="header-right">
          {account ? (
            <div className="wallet-info">
              <span className={`rep-badge${repPulse ? ' rep-pulse' : ''}`}>REP: {reputation}</span>
              <span className="addr-badge">{TRUNCATE(account)}</span>
              <span className="connected-dot" title="Connected" />
            </div>
          ) : (
            <button className="btn-connect" onClick={connectWallet}>Connect MetaMask</button>
          )}
        </div>
      </header>

      {/* ── STATUS BAR ── */}
      {statusMsg && (
        <div className={`status-bar ${statusMsg.error ? 'status-error' : 'status-ok'}`}>
          {statusMsg.text}
        </div>
      )}

      {/* ── WRONG NETWORK BANNER ── */}
      {account && wrongNetwork && (
        <div className="network-banner">
          <span className="network-banner-icon">⚠</span>
          <span>
            Wrong network. Please switch MetaMask to <strong>Hardhat Local</strong> (Chain ID: 31337).
          </span>
        </div>
      )}

      {/* ── ORG REGISTRATION MODAL ── */}
      {showOrgModal && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <LogoIcon size={36} />
              <div>
                <h2 className="modal-title">Register Your Organization</h2>
                <p className="modal-sub">One-time setup · Stored permanently on-chain</p>
              </div>
            </div>
            <form onSubmit={registerOrg} className="modal-form">
              <div className="field">
                <label>Organization Name <span className="required">*</span></label>
                <input
                  type="text"
                  value={orgName}
                  onChange={e => setOrgName(e.target.value)}
                  placeholder="e.g. Cisco Talos, CERT-PK, Palo Alto Unit 42"
                  required
                  disabled={orgModalPending}
                />
              </div>
              <div className="field">
                <label>Organization Type</label>
                <select value={orgType} onChange={e => setOrgType(e.target.value)} disabled={orgModalPending}>
                  <option value="Enterprise">Enterprise</option>
                  <option value="CERT">CERT</option>
                  <option value="Security Vendor">Security Vendor</option>
                  <option value="Government">Government</option>
                </select>
              </div>
              <button type="submit" className="btn-submit modal-btn" disabled={orgModalPending || !orgName.trim()}>
                {orgModalPending ? <><Spinner /> Registering…</> : '⛓ Register on Chain'}
              </button>
            </form>
          </div>
        </div>
      )}

      <main className="main">

        {/* ── SUBMIT FORM ── */}
        <section className="card form-card">
          <h2 className="section-title"><span className="accent">▶</span> Submit Threat Indicator</h2>
          <form onSubmit={submitThreat} className="threat-form">
            <div className="form-row">
              <div className="field">
                <label>Type</label>
                <select value={threatType} onChange={e => setThreatType(e.target.value)} disabled={txPending}>
                  <option value="IP">IP Address</option>
                  <option value="DOMAIN">Domain</option>
                  <option value="HASH">File Hash</option>
                </select>
              </div>
              <div className="field field-grow">
                <label>Indicator <span className="required">*</span></label>
                <input
                  type="text"
                  className={`mono${indicatorError ? ' input-error' : ''}`}
                  value={indicator}
                  onChange={e => { setIndicator(e.target.value); if (e.target.value.trim()) setIndicatorError('') }}
                  placeholder={threatType === 'IP' ? '192.168.1.1' : threatType === 'DOMAIN' ? 'malware.example.com' : 'a1b2c3d4e5f6…'}
                  disabled={txPending}
                />
                {indicatorError && <span className="field-error">{indicatorError}</span>}
              </div>
            </div>

            <div className="field">
              <label>Description <span className="required">*</span></label>
              <textarea
                className={descriptionError ? 'input-error' : ''}
                value={description}
                onChange={e => { setDescription(e.target.value); if (e.target.value.trim()) setDescriptionError('') }}
                placeholder="Describe the threat behavior, campaign, context, or source…"
                disabled={txPending}
              />
              {descriptionError && <span className="field-error">{descriptionError}</span>}
            </div>

            <div className="field">
              <label>Severity: <span className={`sev-label ${SEV_CLASS(severity)}`}>{severity}/10</span></label>
              <div className="slider-wrap">
                <span className="sev-edge-label">Low</span>
                <input type="range" min={1} max={10} value={severity}
                  onChange={e => setSeverity(Number(e.target.value))} disabled={txPending} className="slider" />
                <span className="sev-edge-label">Critical</span>
              </div>
            </div>

            <button type="submit" className="btn-submit" disabled={txPending || isBlocked}>
              {txPending ? <><Spinner /> Submitting…</> : '⬆ Submit to Chain'}
            </button>
          </form>
        </section>

        {/* ── THREAT FEED ── */}
        <section className="card feed-card">
          <div className="feed-header">
            <h2 className="section-title"><span className="accent">▶</span> Threat Feed</h2>
            <span className="threat-count">
              {(searchTerm || typeFilter !== 'All' || severityFilter !== 'All')
                ? `${filteredThreats.length} of ${threats.length} indicators`
                : `${threats.length} indicator${threats.length !== 1 ? 's' : ''}`}
            </span>
          </div>

          {/* filter bar */}
          <div className="filter-bar">
            <div className="filter-search-wrap">
              <span className="search-icon">🔍</span>
              <input
                className="filter-input"
                type="text"
                placeholder="Search indicators and descriptions…"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>
            <select className="filter-select" value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
              <option value="All">All Types</option>
              <option value="IP">IP</option>
              <option value="DOMAIN">Domain</option>
              <option value="HASH">Hash</option>
            </select>
            <select className="filter-select" value={severityFilter} onChange={e => setSeverityFilter(e.target.value)}>
              <option value="All">All Severity</option>
              <option value="Low">Low (1–3)</option>
              <option value="Medium">Medium (4–6)</option>
              <option value="Critical">Critical (7–10)</option>
            </select>
          </div>

          {threats.length === 0 ? (
            <div className="empty-feed">
              <EmptyShield />
              <p className="empty-title">No threats submitted yet.</p>
              <p className="empty-sub">Be the first contributor to the chain.</p>
            </div>
          ) : filteredThreats.length === 0 ? (
            <div className="empty-feed">
              <p className="empty-title">No results match your filters.</p>
              <p className="empty-sub">Try adjusting the search or filter criteria.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="threat-table">
                <thead>
                  <tr>
                    <th>#</th><th>Type</th><th>Indicator</th><th>Description</th>
                    <th>Sev</th><th>Submitter</th><th>Time</th><th>Votes</th><th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredThreats.map(t => {
                    const isOwn        = account && t.submitter.toLowerCase() === account.toLowerCase()
                    const alreadyVoted = votedIds.has(t.id)
                    const canVote      = !isBlocked && !isOwn && !alreadyVoted && !txPending
                    const { name: sName, dotClass, isOrg } = getSubmitterDisplay(t.submitter)
                    const truncInd = t.indicator.length > 22 ? t.indicator.slice(0, 22) + '…' : t.indicator

                    return (
                      <tr key={t.id}>
                        <td className="col-id">{t.id}</td>
                        <td>
                          <span className={`type-badge type-${t.threatType.toLowerCase()}`}>{t.threatType}</span>
                        </td>
                        <td className="col-indicator">
                          <div className="indicator-cell">
                            <span className="mono indicator-text">{truncInd}</span>
                            {t.indicator.length > 22 && (
                              <div className="indicator-tooltip">{t.indicator}</div>
                            )}
                          </div>
                        </td>
                        <td className="col-desc">{t.description || <em className="muted">—</em>}</td>
                        <td>
                          <span className={`sev-badge ${SEV_CLASS(t.severity)}`}>{t.severity}</span>
                        </td>
                        <td className="col-submitter">
                          <span className={`rep-dot ${dotClass}`} />
                          <span className={isOrg ? 'org-name' : 'mono muted'}>{sName}</span>
                        </td>
                        <td className="muted col-time">{t.timestamp}</td>
                        <td className="col-votes">
                          <span className="vote-count up">▲{t.upvotes}</span>{' '}
                          <span className="vote-count down">▼{t.downvotes}</span>
                        </td>
                        <td className="col-action">
                          {isOwn       ? <span className="own-label">own</span>
                          : alreadyVoted ? <span className="voted-label">voted</span>
                          : (
                            <div className="vote-btns">
                              <button className="btn-vote btn-up"   onClick={() => vote(t.id, true)}  disabled={!canVote} title="Upvote">👍</button>
                              <button className="btn-vote btn-down" onClick={() => vote(t.id, false)} disabled={!canVote} title="Downvote">👎</button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* ── TOAST ── */}
      {toast && <div className="toast" key={toast.id}>{toast.text}</div>}
    </div>
  )
}

export default App
