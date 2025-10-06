window.AdminDashboard = function AdminDashboard() {
  const { Container, Table, Badge, Button, Form, Spinner, Alert, Tabs, Tab, Modal } = ReactBootstrap;
  const [theme, setTheme] = React.useState(document.documentElement.getAttribute('data-theme') || 'dark');
  React.useEffect(()=>{
    const el = document.documentElement;
    const obs = new MutationObserver(() => {
      const t = el.getAttribute('data-theme') || 'dark';
      setTheme(t);
    });
    obs.observe(el, { attributes: true, attributeFilter: ['data-theme'] });
    return ()=> obs.disconnect();
  },[]);
  const ALLOWED_CCYS = ['EUR','USD','GHS','XAF'];
  const [fin, setFin] = React.useState({ total:0, withdrawn:0, pending:0, available:0, currency:'USD', withdrawals:[], series:[] });
  const [fx, setFx] = React.useState({ base:'USD', rates:{}, ts:0 });
  const [displayCcy, setDisplayCcy] = React.useState('USD');
  const [convFrom, setConvFrom] = React.useState('USD');
  const [convTo, setConvTo] = React.useState('EUR');
  const [convAmt, setConvAmt] = React.useState('100');
  const [fxLoading, setFxLoading] = React.useState(false);
  const [fxOverrides, setFxOverrides] = React.useState({ base:'USD', rates:{} });
  const [wdAmount, setWdAmount] = React.useState('');
  const [wdNote, setWdNote] = React.useState('');
  const [orders, setOrders] = React.useState([]);
  const [orderStatusFilter, setOrderStatusFilter] = React.useState('all');
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const [reason, setReason] = React.useState('');
  const [services, setServices] = React.useState([]);
  const [svcForm, setSvcForm] = React.useState({ id: 0, slug:'', title:'', description:'', base_price:0, image_url:'', featuresText:'' });
  const [showSvcModal, setShowSvcModal] = React.useState(false);
  const [users, setUsers] = React.useState([]);
  const [examples, setExamples] = React.useState([]);
  const [exForm, setExForm] = React.useState({ title:'', url:'', description:'', tagsText:'', image:'' });
  const [showExModal, setShowExModal] = React.useState(false);
  const [exPrevLoading, setExPrevLoading] = React.useState(false);
  const [exPrevError, setExPrevError] = React.useState('');
  const [exTagsLoading, setExTagsLoading] = React.useState(false);
  const [exTagsError, setExTagsError] = React.useState('');
  const [carousel, setCarousel] = React.useState([]);
  const [carCounts, setCarCounts] = React.useState({});
  const [carForm, setCarForm] = React.useState({ image:'', title:'', text:'', buttonsText:'' });
  const [carEditIndex, setCarEditIndex] = React.useState(-1);
  const [showCarModal, setShowCarModal] = React.useState(false);
  function isValidUrl(u){ try { const x = new URL(u); return x.protocol==='http:'||x.protocol==='https:'; } catch { return false; } }
  function extractTags(text){
    const stop = new Set(['de','la','el','para','con','en','y','o','u','un','una','del','los','las','por','al','a','que','es','son','sitio','web','online','pagina','página','the','and','from','for','this','that','your']);
    const words = (text||'').toLowerCase().replace(/[^a-záéíóúñü0-9\s]/gi,' ').split(/\s+/).filter(Boolean);
    const freq = new Map();
    for (const w of words){ if (w.length<4 || stop.has(w)) continue; freq.set(w, (freq.get(w)||0)+1); }
    const sorted = [...freq.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([w])=>w);
    // Capitalize nicely
    return sorted.map(w=>w.charAt(0).toUpperCase()+w.slice(1));
  }

  function parseToken() {
    try {
      const t = api.token(); if (!t) return null;
      const parts = t.split('.'); if (parts.length < 2) return null;
      return JSON.parse(atob(parts[1]));
    } catch { return null; }
  }
  const payload = parseToken();
  const isAdmin = payload && payload.role === 'admin';

  React.useEffect(()=>{
    setLoading(true); setError(null);
    Promise.all([
      api.listOrders(),
      api.getServices(),
      isAdmin ? api.listUsers() : Promise.resolve([]),
    api.getExamples(),
      isAdmin ? api.financeSummary() : Promise.resolve(fin),
      isAdmin ? api.getCurrencySettings() : Promise.resolve(null),
    api.getCarousel(),
      isAdmin ? api.getCarouselClickStats().catch(()=>null) : Promise.resolve(null),
    ]).then(async ([os, ss, us, ex, fi, cs, car, stats])=>{
      setOrders(os); setServices(ss); setUsers(us); setExamples(ex);
    setCarousel(Array.isArray(car)?car:[]);
      if (stats && stats.counts) setCarCounts(stats.counts || {});
      if (isAdmin) {
        setFin(fi);
        let base = (cs && cs.base) ? cs.base : (fi.currency || 'USD');
        if (!ALLOWED_CCYS.includes(base)) base = 'USD';
        setFx(f=>({ ...f, base })); setDisplayCcy(base);
    try { const r = await api.getRates(base); setFx({ base, rates: r.rates||{}, ts: r.ts||0 }); } catch(_) {}
    try { const ov = await api.getCurrencyOverrides(); setFxOverrides(ov); } catch(_) {}
      }
    }).catch(e=>setError(e.message||String(e))).finally(()=>setLoading(false));
  },[isAdmin]);

  function convert(amount, to){
    const base = fx.base || 'USD';
    if (!amount) return 0;
    if (!to || to===base) return Number(amount);
    const rate = fx.rates?.[to];
    return rate ? Number(amount) * Number(rate) : Number(amount);
  }

  // Auto-refresh FX every 60s
  React.useEffect(()=>{
    let timer;
    async function refresh(){
      try { setFxLoading(true); const r = await api.getRates(fx.base||'USD'); setFx(x=>({ ...x, rates:r.rates||{}, ts:r.ts||0 })); }
      catch(_){}
      finally { setFxLoading(false); }
    }
    refresh();
  timer = setInterval(refresh, 30000);
    return ()=> clearInterval(timer);
  }, [fx.base]);

  async function doAccept(id) {
    try { await api.acceptOrder(id); setOrders(o=>o.map(x=>x.id===id?{...x,status:'accepted'}:x)); }
    catch(e){ alert(e.message||e); }
  }
  async function doReject(id) {
    const r = reason || prompt('Motivo de rechazo:', 'Falta información');
    if (!r) return;
    try { await api.rejectOrder(id, r); setOrders(o=>o.map(x=>x.id===id?{...x,status:'rejected'}:x)); }
    catch(e){ alert(e.message||e); }
  }

  return (
  <Container className="py-4 admin-panel">
      <h2>Panel Admin</h2>
      {!isAdmin && <Alert variant="warning">No eres administrador. Solo verás tus propios pedidos.</Alert>}
      {loading ? <Spinner animation="border"/> : error ? <Alert variant="danger">{error}</Alert> : (
        <Tabs defaultActiveKey="orders" className="mb-3">
          <Tab eventKey="orders" title="Pedidos">
            {/* Filtro por estado */}
            <div className="d-flex align-items-center justify-content-between mb-2">
              <div className="d-flex flex-wrap gap-2">
                {(() => {
                  const statuses = Array.from(new Set(orders.map(o => o.status || 'unknown'))).sort();
                  const counts = orders.reduce((acc, o) => { const k = o.status || 'unknown'; acc[k] = (acc[k]||0)+1; return acc; }, {});
                  const allCount = orders.length;
                  const opts = ['all', ...statuses];
                  return opts.map(s => (
                    <button key={s}
                      className={`btn btn-sm ${orderStatusFilter===s ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={()=>setOrderStatusFilter(s)}>
                      {s==='all' ? 'Todos' : s}
                      <span className="badge ms-2">{s==='all' ? allCount : (counts[s]||0)}</span>
                    </button>
                  ));
                })()}
              </div>
            </div>
            <Table className="admin-table table-striped" variant={theme==='dark' ? 'dark' : undefined} responsive hover>
              <thead>
                <tr>
                  <th>ID</th><th>Cliente</th><th>Total</th><th>Estado</th><th>Revisión</th><th>Items</th><th>Creado</th><th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const list = orderStatusFilter==='all' ? orders : orders.filter(o => (o.status||'unknown')===orderStatusFilter);
                  const sorted = [...list].sort((a,b)=> new Date(b.created_at||0) - new Date(a.created_at||0));
                  return sorted;
                })().map(o => (
                  <tr key={o.id}>
                    <td>{o.id}</td>
                    <td>{o.user_id}</td>
                    <td>${o.total}</td>
                    <td><span className={`badge badge-status-${o.status}`}>{o.status}</span></td>
                    <td>{(o.review_status||'none')}{o.preview_url ? (<span> · <a href={o.preview_url} target="_blank" rel="noreferrer">Ver</a></span>) : null}</td>
                    <td>{o.items_count ?? '-'}</td>
                    <td>{o.created_at}</td>
                    <td className="d-flex gap-2">
                      <Button size="sm" variant="success" disabled={!isAdmin || o.status!=='pending'} onClick={()=>doAccept(o.id)}>Aceptar</Button>
                      <Button size="sm" variant="danger" disabled={!isAdmin || o.status!=='pending'} onClick={()=>doReject(o.id)}>Rechazar</Button>
                      <Button size="sm" variant="outline-info" disabled={!isAdmin || o.status!=='paid' || o.review_status==='approved'} onClick={async()=>{
                        const url = prompt('URL de preview (https://...)', o.preview_url||''); if (!url) return;
                        try { await api.request(`/api/admin/orders/${o.id}/preview`, { method: 'POST', body: { preview_url: url } });
                          setOrders(list=>list.map(x=>x.id===o.id?{...x, preview_url:url, review_status:'awaiting_review'}:x));
                        } catch(err) { alert(err.message||String(err)); }
                      }}>Enviar preview</Button>
                    </td>
                  </tr>
                ))}
                {(() => {
                  const list = orderStatusFilter==='all' ? orders : orders.filter(o => (o.status||'unknown')===orderStatusFilter);
                  return list.length === 0 ? (<tr><td colSpan="8" className="text-center text-muted">Sin pedidos</td></tr>) : null;
                })()}
              </tbody>
            </Table>
          </Tab>
          <Tab eventKey="services" title="Servicios">
            {!isAdmin ? <Alert variant="secondary">Solo administradores</Alert> : (
              <div>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="fw-semibold">Gestiona tus servicios</div>
                  <Button variant="success" size="sm" onClick={()=>{ setSvcForm({ id:0, slug:'', title:'', description:'', base_price:0, image_url:'', featuresText:'' }); setShowSvcModal(true); }}>Nuevo servicio</Button>
                </div>
                <Table variant="dark" responsive hover>
                  <thead>
                    <tr><th>ID</th><th>Slug</th><th>Título</th><th>Precio</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {services.map(s => (
                      <tr key={s.id}>
                        <td>{s.id}</td><td>{s.slug}</td><td>{s.title}</td><td>${s.base_price}</td>
                        <td className="d-flex gap-2">
                          <Button size="sm" variant="outline-info" onClick={()=>{
                            const opts = s.options || {};
                            setSvcForm({ id:s.id, slug:s.slug, title:s.title, description:s.description||'', base_price:s.base_price, image_url: opts.image_url || '', featuresText: (opts.features||[]).join(', ') });
                            setShowSvcModal(true);
                          }}>Editar</Button>
                          <Button size="sm" variant="outline-danger" onClick={async()=>{ if(confirm('Eliminar servicio?')){ try{ await api.deleteService(s.id); setServices(list=>list.filter(x=>x.id!==s.id)); }catch(err){ alert(err.message||err); } } }}>Eliminar</Button>
                        </td>
                      </tr>
                    ))}
                    {services.length===0 && (<tr><td colSpan="5" className="text-muted text-center">Sin servicios</td></tr>)}
                  </tbody>
                </Table>

                <Modal show={showSvcModal} onHide={()=>setShowSvcModal(false)}>
                  <Modal.Header closeButton>
                    <Modal.Title>{svcForm.id ? 'Editar servicio' : 'Nuevo servicio'}</Modal.Title>
                  </Modal.Header>
                  <Form onSubmit={async e=>{
                    e.preventDefault();
                    try {
                      const payloadObj = {
                        id: svcForm.id || undefined,
                        slug: svcForm.slug.trim(),
                        title: svcForm.title.trim(),
                        description: svcForm.description,
                        base_price: parseFloat(String(svcForm.base_price||0)),
                        options: {
                          image_url: svcForm.image_url.trim() || undefined,
                          features: (svcForm.featuresText||'').split(',').map(x=>x.trim()).filter(Boolean)
                        }
                      };
                      const fd = new FormData();
                      fd.append('payload', JSON.stringify(payloadObj));
                      if (svcForm.imageFile) fd.append('image', svcForm.imageFile);
                      await api.request('/api/admin/services', { method: 'POST', body: fd });
                      const list = await api.getServices(); setServices(list);
                      setShowSvcModal(false);
                    } catch(err) { alert(err.message||String(err)); }
                  }}>
                    <Modal.Body>
                      <div className="row g-2">
                        <div className="col-md-4">
                          <Form.Label>Slug</Form.Label>
                          <Form.Control required placeholder="slug" value={svcForm.slug} onChange={e=>setSvcForm({...svcForm, slug:e.target.value})} />
                        </div>
                        <div className="col-md-8">
                          <Form.Label>Título</Form.Label>
                          <Form.Control required placeholder="título" value={svcForm.title} onChange={e=>setSvcForm({...svcForm, title:e.target.value})} />
                        </div>
                        <div className="col-12">
                          <Form.Label>Descripción</Form.Label>
                          <Form.Control as="textarea" rows={3} placeholder="descripción" value={svcForm.description} onChange={e=>setSvcForm({...svcForm, description:e.target.value})} />
                        </div>
                        <div className="col-md-4">
                          <Form.Label>Precio base</Form.Label>
                          <Form.Control type="number" min="0" step="0.01" required placeholder="0.00" value={svcForm.base_price} onChange={e=>setSvcForm({...svcForm, base_price: e.target.value})} />
                        </div>
                        <div className="col-md-8">
                          <Form.Label>Imagen (URL)</Form.Label>
                          <Form.Control placeholder="https://..." value={svcForm.image_url} onChange={e=>setSvcForm({...svcForm, image_url: e.target.value})} />
                        </div>
                        <div className="col-12">
                          <Form.Label>Subir imagen</Form.Label>
                          <Form.Control type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setSvcForm({...svcForm, imageFile: e.target.files && e.target.files[0]})} />
                        </div>
                        <div className="col-12">
                          <Form.Label>Características (separadas por coma)</Form.Label>
                          <Form.Control placeholder="Responsive, SEO, Soporte" value={svcForm.featuresText} onChange={e=>setSvcForm({...svcForm, featuresText: e.target.value})} />
                        </div>
                      </div>
                    </Modal.Body>
                    <Modal.Footer>
                      <Button variant="secondary" onClick={()=>setShowSvcModal(false)}>Cancelar</Button>
                      <Button type="submit" variant="primary">Guardar</Button>
                    </Modal.Footer>
                  </Form>
                </Modal>
              </div>
            )}
          </Tab>
          <Tab eventKey="users" title="Usuarios">
            {!isAdmin ? <Alert variant="secondary">Solo administradores</Alert> : (
              <Table variant="dark" responsive hover>
                <thead><tr><th>ID</th><th>Nombre</th><th>Email</th><th>Rol</th><th>Creado</th><th>Acciones</th></tr></thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id}>
                      <td>{u.id}</td><td>{u.name}</td><td>{u.email}</td><td>{u.role}</td><td>{u.created_at}</td>
                      <td>
                        <Button size="sm" variant="outline-warning" disabled={u.role==='admin'} onClick={async()=>{ try{ await api.promoteUser(u.id); setUsers(list=>list.map(x=>x.id===u.id?{...x,role:'admin'}:x)); }catch(err){ alert(err.message||err); } }}>Hacer admin</Button>
                      </td>
                    </tr>
                  ))}
                  {users.length===0 && (<tr><td colSpan="6" className="text-muted text-center">Sin usuarios</td></tr>)}
                </tbody>
              </Table>
            )}
          </Tab>
          <Tab eventKey="examples" title="Ejemplos">
            {!isAdmin ? <Alert variant="secondary">Solo administradores</Alert> : (
              <div>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <div className="fw-semibold">Gestiona los links de ejemplos</div>
                  <Button variant="success" size="sm" onClick={()=>{ setExForm({ title:'', url:'', description:'', tagsText:'', image:'' }); setShowExModal(true); }}>Nuevo ejemplo</Button>
                </div>
                <Table variant="dark" responsive hover>
                  <thead>
                    <tr><th>Título</th><th>URL</th><th>Tags</th><th>Imagen</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {examples.map((e, idx) => (
                      <tr key={idx}>
                        <td>{e.title}</td>
                        <td><a href={e.url} target="_blank" rel="noreferrer">{e.url}</a></td>
                        <td>{(e.tags||[]).join(', ')}</td>
                        <td className="text-truncate" style={{maxWidth:150}}>{e.image || '-'}</td>
                        <td className="d-flex gap-2">
                          <Button size="sm" variant="outline-info" onClick={()=>{
                            setExForm({ title:e.title, url:e.url, description:e.description||'', tagsText:(e.tags||[]).join(', '), image:e.image||'' });
                            setShowExModal(true);
                          }}>Editar</Button>
                          <Button size="sm" variant="outline-secondary" disabled={idx===0} onClick={()=>{
                            setExamples(list=>{
                              const copy = list.slice();
                              const tmp = copy[idx-1]; copy[idx-1] = copy[idx]; copy[idx] = tmp; return copy;
                            });
                          }}>Subir</Button>
                          <Button size="sm" variant="outline-secondary" disabled={idx===examples.length-1} onClick={()=>{
                            setExamples(list=>{
                              const copy = list.slice();
                              const tmp = copy[idx+1]; copy[idx+1] = copy[idx]; copy[idx] = tmp; return copy;
                            });
                          }}>Bajar</Button>
                          <Button size="sm" variant="outline-danger" onClick={()=>{
                            if (!confirm('Eliminar este ejemplo?')) return;
                            setExamples(list=>list.filter((_,i)=>i!==idx));
                          }}>Eliminar</Button>
                        </td>
                      </tr>
                    ))}
                    {examples.length===0 && (<tr><td colSpan="5" className="text-muted text-center">Sin ejemplos</td></tr>)}
                  </tbody>
                </Table>
                <div className="d-flex justify-content-end">
                  <Button size="sm" variant="primary" onClick={async()=>{
                    const invalid = examples.filter(x=>!x.title || !isValidUrl(x.url));
                    if (invalid.length>0) { alert('Hay ejemplos con Título/URL inválidos. Revisa la lista.'); return; }
                    try { await api.saveExamples(examples); alert('Guardado'); }
                    catch(err){ alert(err.message||String(err)); }
                  }}>Guardar cambios</Button>
                  <Button size="sm" className="ms-2" variant="outline-warning" onClick={async()=>{
                    try { await api.request('/api/admin/examples/clear-cache', { method: 'POST' }); alert('Caché limpiada'); }
                    catch(err){ alert(err.message||String(err)); }
                  }}>Limpiar caché de previews</Button>
                </div>

                <Modal show={showExModal} onHide={()=>setShowExModal(false)}>
                  <Modal.Header closeButton><Modal.Title>{exForm.url ? 'Editar' : 'Nuevo'} ejemplo</Modal.Title></Modal.Header>
                  <Form onSubmit={e=>{ e.preventDefault();
                    const item = {
                      title: exForm.title.trim(),
                      url: exForm.url.trim(),
                      description: exForm.description,
                      tags: (exForm.tagsText||'').split(',').map(x=>x.trim()).filter(Boolean),
                      image: exForm.image.trim(),
                    };
                    if (!item.title || !item.url) { alert('Título y URL son obligatorios'); return; }
                    if (!isValidUrl(item.url)) { alert('URL inválida. Debe comenzar con http(s)://'); return; }
                    setExamples(list=>{
                      const idx = list.findIndex(x=>x.url===item.url);
                      if (idx>=0) { const copy = list.slice(); copy[idx] = item; return copy; }
                      return [...list, item];
                    });
                    setShowExModal(false);
                  }}>
                    <Modal.Body>
                      <div className="row g-2">
                        <div className="col-md-6">
                          <Form.Label>Título</Form.Label>
                          <Form.Control required value={exForm.title} onChange={e=>setExForm({...exForm, title:e.target.value})} />
                        </div>
                        <div className="col-md-6">
                          <Form.Label>URL</Form.Label>
                          <div className="input-group">
                            <Form.Control required type="url" placeholder="https://..." value={exForm.url} onChange={e=>setExForm({...exForm, url:e.target.value})} />
                            <Button variant="outline-secondary" disabled={exPrevLoading || !isValidUrl(exForm.url)} onClick={async()=>{
                              if (!isValidUrl(exForm.url)) { alert('URL inválida'); return; }
                              setExPrevLoading(true); setExPrevError('');
                              try {
                                const p = await api.request(`/api/examples/preview?url=${encodeURIComponent(exForm.url)}`);
                                const next = { ...exForm };
                                if (!next.title || confirm('¿Reemplazar título por el detectado?')) next.title = p.title || next.title;
                                if (!next.description || confirm('¿Reemplazar descripción por la detectada?')) next.description = p.description || next.description;
                                // No establecemos imagen desde preview para evitar CSP; se usa preview automáticamente en la vista pública si image está vacío
                                setExForm(next);
                              } catch (e) { setExPrevError(String(e.message||e)); }
                              finally { setExPrevLoading(false); }
                            }}>Rellenar desde preview</Button>
                          </div>
                          {exPrevLoading && <div className="form-text">Buscando datos…</div>}
                          {exPrevError && <div className="text-danger small">{exPrevError}</div>}
                        </div>
                        <div className="col-12">
                          <Form.Label>Descripción</Form.Label>
                          <Form.Control as="textarea" rows={3} value={exForm.description} onChange={e=>setExForm({...exForm, description:e.target.value})} />
                        </div>
                        <div className="col-12">
                          <Form.Label>Tags (separados por coma)</Form.Label>
                          <div className="input-group">
                            <Form.Control value={exForm.tagsText} onChange={e=>setExForm({...exForm, tagsText: e.target.value})} />
                            <Button variant="outline-secondary" disabled={exTagsLoading || !isValidUrl(exForm.url)} onClick={async()=>{
                              if (!isValidUrl(exForm.url)) { alert('URL inválida'); return; }
                              setExTagsLoading(true); setExTagsError('');
                              try {
                                const p = await api.request(`/api/examples/preview?url=${encodeURIComponent(exForm.url)}`);
                                const tags = extractTags(`${p.title||''} ${p.description||''}`);
                                if (!tags.length) { setExTagsError('No se detectaron tags'); }
                                setExForm(f=>{
                                  const current = (f.tagsText||'').split(',').map(x=>x.trim()).filter(Boolean);
                                  const merged = Array.from(new Set([...current, ...tags]));
                                  return { ...f, tagsText: merged.join(', ') };
                                });
                              } catch(e){ setExTagsError(String(e.message||e)); }
                              finally { setExTagsLoading(false); }
                            }}>Sugerir tags</Button>
                          </div>
                          {exTagsLoading && <div className="form-text">Analizando…</div>}
                          {exTagsError && <div className="text-danger small">{exTagsError}</div>}
                        </div>
                        <div className="col-12">
                          <Form.Label>Imagen (URL)</Form.Label>
                          <Form.Control placeholder="https://..." value={exForm.image} onChange={e=>setExForm({...exForm, image:e.target.value})} />
                        </div>
                        {exForm.image && (
                          <div className="col-12">
                            <div className="ratio ratio-16x9">
                              <img src={exForm.image} alt="preview" className="rounded object-fit-cover" onError={(ev)=>{ ev.currentTarget.style.display='none'; }} />
                            </div>
                          </div>
                        )}
                        <div className="col-12">
                          <Form.Label>Subir imagen</Form.Label>
                          <Form.Control type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{
                            const file = e.target.files && e.target.files[0]; if (!file) return;
                            try { const res = await api.uploadExampleImage(file); setExForm(f=>({...f, image: res.url})); }
                            catch(err){ alert(err.message||String(err)); }
                          }} />
                        </div>
                      </div>
                    </Modal.Body>
                    <Modal.Footer>
                      <Button variant="secondary" onClick={()=>setShowExModal(false)}>Cancelar</Button>
                      <Button type="submit" variant="primary">Aceptar</Button>
                    </Modal.Footer>
                  </Form>
                </Modal>
              </div>
            )}
          </Tab>
          <Tab eventKey="finance" title="Finanzas">
            {!isAdmin ? <Alert variant="secondary">Solo administradores</Alert> : (
              <div>
                <div className="row g-3 mb-3">
                  <div className="col-12 d-flex align-items-end gap-2">
                    <div>
                      <div className="small text-muted">Moneda base</div>
                      <Form.Select value={fx.base} onChange={async e=>{
                        const base = e.target.value; setFx(x=>({...x, base})); setDisplayCcy(base);
                        try { await api.saveCurrencySettings({ base }); const r = await api.getRates(base); setFx({ base, rates: r.rates||{}, ts: r.ts||0 }); const next = await api.financeSummary(); setFin(next); } catch(err){ alert(err.message||String(err)); }
                      }} style={{width:160}}>
                        {['EUR','USD','GHS','XAF'].map(ccy=> <option key={ccy} value={ccy}>{ccy}</option>)}
                      </Form.Select>
                    </div>
                    <div>
                      <div className="small text-muted">Mostrar en</div>
                      <Form.Select value={displayCcy} onChange={e=>setDisplayCcy(e.target.value)} style={{width:160}}>
                        {[fx.base,'EUR','USD','GHS','XAF'].filter((v,i,a)=>a.indexOf(v)===i && ['EUR','USD','GHS','XAF'].includes(v)).map(ccy=> <option key={ccy} value={ccy}>{ccy}</option>)}
                      </Form.Select>
                    </div>
                    <div className="small text-muted ms-2">Tasa: {fx.ts ? new Date(fx.ts*1000).toLocaleString() : '-'} {fxLoading && <span className="ms-1">(actualizando...)</span>}</div>
                    <Button size="sm" variant="outline-secondary" onClick={async()=>{
                      try { setFxLoading(true); const r = await api.getRates(fx.base||'USD'); setFx(x=>({ ...x, rates:r.rates||{}, ts:r.ts||0 })); }
                      catch(err){ alert(err.message||String(err)); }
                      finally { setFxLoading(false); }
                    }}>Actualizar</Button>
                    <div className="ms-auto small">
                      <div className="d-flex gap-2 align-items-center">
                        <span className="text-muted">FX en vivo</span>
                        {['EUR','USD','GHS','XAF'].map(sym=> (
                          <span key={sym} className="badge rounded-pill fx-pill">
                            {sym}: {(fx.rates?.[sym] ? fx.rates[sym].toFixed(3) : (sym===fx.base? '1.000':'-'))}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="row g-3 mb-3">
                  {[
                    { label:'Total cobrado', value: fin.total, tone:'primary' },
                    { label:'Retirado', value: fin.withdrawn, tone:'secondary' },
                    { label:'Pendiente', value: fin.pending, tone:'warning' },
                    { label:'Disponible', value: fin.available, tone:'success' },
                  ].map((k,i)=> (
                    <div key={i} className="col-md-3">
                      <div className="p-3 rounded border" style={{
                        background: 'color-mix(in oklab, var(--surface), transparent 10%)',
                        boxShadow: '0 8px 30px -10px color-mix(in oklab, var(--accent-2), transparent 70%)'
                      }}>
                        <div className="small text-muted">{k.label}</div>
                        <div className="fs-4 fw-bold">{displayCcy} ${convert(k.value, displayCcy).toFixed(2)}</div>
                        <div className="progress mt-2" role="progressbar" aria-valuemin="0" aria-valuemax="100">
                          <div className={`progress-bar bg-${k.tone}`} style={{width: `${Math.min(100, (fin.total>0 ? (k.value/Math.max(fin.total, k.value))*100 : 0)).toFixed(0)}%`}} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-lg-8">
                    <div className="p-3 rounded border" style={{background:'color-mix(in oklab, var(--surface), transparent 10%)'}}>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <div className="fw-semibold">Ingresos últimos 12 meses</div>
                        <div className="small text-muted">{displayCcy}</div>
                      </div>
                      <div style={{height:120}}>
                        {/* Sparkline simple sin librerías: SVG */}
                        {(() => {
                          const data = (fin.series||[]).map(p=>convert(p.total, displayCcy));
                          const W = 700, H = 120, P = 8;
                          const max = Math.max(1, ...data);
                          const step = (W - P*2) / Math.max(1, data.length - 1);
                          const pts = data.map((v,i)=>[P + i*step, H - P - (v/max)*(H-P*2)]);
                          const d = pts.map((p,i)=> (i===0? `M ${p[0]},${p[1]}` : `L ${p[0]},${p[1]}`)).join(' ');
                          const area = d + ` L ${P + (data.length-1)*step},${H-P} L ${P},${H-P} Z`;
                          return (
                            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" width="100%" height="100%">
                              <path d={area} fill="color-mix(in oklab, var(--primary), transparent 80%)" />
                              <path d={d} stroke="var(--primary)" strokeWidth="2" fill="none" />
                            </svg>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                  <div className="col-lg-4">
                    <div className="p-3 rounded border" style={{background:'color-mix(in oklab, var(--surface), transparent 10%)'}}>
                      <div className="fw-semibold mb-2">Conversor rápido</div>
                      <div className="row g-2 align-items-end">
                        <div className="col-12"><Form.Label>Monto</Form.Label><Form.Control value={convAmt} onChange={e=>setConvAmt(e.target.value)} /></div>
                        <div className="col-6"><Form.Label>De</Form.Label><Form.Select value={convFrom} onChange={e=>setConvFrom(e.target.value)}>{[fx.base,'EUR','USD','GHS','XAF'].filter((v,i,a)=>a.indexOf(v)===i && ['EUR','USD','GHS','XAF'].includes(v)).map(c=> <option key={c} value={c}>{c}</option>)}</Form.Select></div>
                        <div className="col-6"><Form.Label>A</Form.Label><Form.Select value={convTo} onChange={e=>setConvTo(e.target.value)}>{[fx.base,'EUR','USD','GHS','XAF'].filter((v,i,a)=>a.indexOf(v)===i && ['EUR','USD','GHS','XAF'].includes(v)).map(c=> <option key={c} value={c}>{c}</option>)}</Form.Select></div>
                        <div className="col-12">
                          <div className="p-2 rounded border" style={{background:'color-mix(in oklab, var(--accent-1), transparent 90%)'}}>
                            {(() => {
                              const amt = parseFloat(String(convAmt||0))||0;
                              // Convert via base: from -> base -> to
                              const rFrom = convFrom===fx.base ? 1 : (fx.rates?.[convFrom] || 0);
                              const rTo = convTo===fx.base ? 1 : (fx.rates?.[convTo] || 0);
                              if (!rFrom || !rTo) return <div className="text-warning">Tasa no disponible para {convFrom} o {convTo}</div>;
                              const toBase = convFrom===fx.base ? amt : (amt / rFrom);
                              const toOut = convTo===fx.base ? toBase : (toBase * rTo);
                              return <div className="fs-5 fw-bold">≈ {convTo} ${toOut.toFixed(2)}</div>;
                            })()}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="row g-3 mb-3">
                  <div className="col-lg-8">
                    <div className="p-3 rounded border" style={{background:'color-mix(in oklab, var(--surface), transparent 10%)'}}>
                      <div className="d-flex justify-content-between align-items-center">
                        <div className="fw-semibold">Overrides de tasas (opcional)</div>
                        <div className="small text-muted">Útil si el proveedor no entrega GHS/XAF a tiempo</div>
                      </div>
                      <div className="row g-2 mt-2">
                        <div className="col-md-3">
                          <Form.Label>Base</Form.Label>
                          <Form.Select value={fxOverrides.base} onChange={e=>setFxOverrides(o=>({...o, base:e.target.value}))}>
                            {[fx.base,'EUR','USD','GHS','XAF'].filter((v,i,a)=>a.indexOf(v)===i && ['EUR','USD','GHS','XAF'].includes(v)).map(c=> <option key={c} value={c}>{c}</option>)}
                          </Form.Select>
                        </div>
                        {['EUR','USD','GHS','XAF'].filter(c=>c!==fxOverrides.base).map(code=> (
                          <div key={code} className="col-md-3">
                            <Form.Label>{code}</Form.Label>
                            <Form.Control value={fxOverrides.rates?.[code] ?? ''} placeholder="e.g. 11.23" onChange={e=>{
                              const val = e.target.value; setFxOverrides(o=>{ const next = { ...o, rates: { ...(o.rates||{}) } }; if (val==='') delete next.rates[code]; else next.rates[code] = val; return next; });
                            }} />
                          </div>
                        ))}
                        <div className="col-12 d-flex gap-2">
                          <Button size="sm" variant="outline-secondary" onClick={async()=>{
                            try { await api.saveCurrencyOverrides({ base: fxOverrides.base, rates: fxOverrides.rates }); const r = await api.getRates(fx.base||fxOverrides.base||'USD'); setFx(x=>({ ...x, rates:r.rates||{}, ts:r.ts||0 })); alert('Overrides guardados'); }
                            catch(err){ alert(err.message||String(err)); }
                          }}>Guardar overrides</Button>
                          <Button size="sm" variant="outline-primary" onClick={async()=>{
                            try { const r = await api.getRates(fx.base||'USD'); setFx(x=>({ ...x, rates:r.rates||{}, ts:r.ts||0 })); alert('Tasas actualizadas'); }
                            catch(err){ alert(err.message||String(err)); }
                          }}>Refrescar tasas</Button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <Form className="row g-2 align-items-end mb-3" onSubmit={async e=>{ e.preventDefault();
                  const amt = parseFloat(String(wdAmount||0)); if (!amt || amt<=0) { alert('Monto inválido'); return; }
                  try { await api.financeWithdraw(amt, wdNote); const next = await api.financeSummary(); setFin(next); setWdAmount(''); setWdNote(''); alert('Solicitud de retiro creada'); }
                  catch(err){ alert(err.message||String(err)); }
                }}>
                  <div className="col-md-3">
                    <Form.Label>Monto a retirar</Form.Label>
                    <Form.Control type="number" min="0" step="0.01" value={wdAmount} onChange={e=>setWdAmount(e.target.value)} placeholder="0.00" />
                  </div>
                  <div className="col-md-6">
                    <Form.Label>Nota (opcional)</Form.Label>
                    <Form.Control value={wdNote} onChange={e=>setWdNote(e.target.value)} placeholder="Referencia bancaria, comentarios..." />
                  </div>
                  <div className="col-md-3">
                    <Button type="submit" className="w-100" variant="primary" disabled={parseFloat(String(wdAmount||0))<=0 || parseFloat(String(wdAmount||0))>fin.available}>Solicitar retiro</Button>
                  </div>
                </Form>
                <Table className="admin-table table-striped" variant={theme==='dark' ? 'dark' : undefined} responsive hover>
                  <thead>
                    <tr><th>ID</th><th>Monto</th><th>Moneda</th><th>Estado</th><th>Nota</th><th>Creado</th><th>Procesado</th><th>Acciones</th></tr>
                  </thead>
                  <tbody>
                    {fin.withdrawals.map(w => (
                      <tr key={w.id}>
                        <td>{w.id}</td>
                        <td>${convert(w.amount, displayCcy).toFixed(2)} ({displayCcy})</td>
                        <td>{displayCcy}</td>
                        <td><Badge bg={w.status==='requested'?'warning':w.status==='rejected'?'danger':w.status==='paid'?'success':'secondary'}>{w.status}</Badge></td>
                        <td className="text-truncate" style={{maxWidth:200}}>{w.note||'-'}</td>
                        <td>{w.created_at}</td>
                        <td>{w.processed_at||'-'}</td>
                        <td className="d-flex gap-2">
                          {w.status==='requested' && (
                            <>
                              <Button size="sm" variant="outline-success" onClick={async()=>{ try{ await api.financeUpdateWithdrawalStatus(w.id, 'approved'); setFin(await api.financeSummary()); }catch(err){ alert(err.message||String(err)); } }}>Aprobar</Button>
                              <Button size="sm" variant="outline-danger" onClick={async()=>{ try{ await api.financeUpdateWithdrawalStatus(w.id, 'rejected'); setFin(await api.financeSummary()); }catch(err){ alert(err.message||String(err)); } }}>Rechazar</Button>
                            </>
                          )}
                          {w.status==='approved' && (
                            <Button size="sm" variant="success" onClick={async()=>{ try{ await api.financeUpdateWithdrawalStatus(w.id, 'paid'); setFin(await api.financeSummary()); }catch(err){ alert(err.message||String(err)); } }}>Marcar como pagado</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {fin.withdrawals.length===0 && (<tr><td colSpan="8" className="text-center text-muted">Sin retiros</td></tr>)}
                  </tbody>
                </Table>
              </div>
            )}
          </Tab>
            <Tab eventKey="carousel" title="Carousel">
              {!isAdmin ? <Alert variant="secondary">Solo administradores</Alert> : (
                <div>
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <div className="fw-semibold">Slides</div>
                    <Button size="sm" variant="success" onClick={()=>{ setCarEditIndex(-1); setCarForm({ image:'', title:'', text:'', buttonsText:'' }); setShowCarModal(true); }}>Nuevo slide</Button>
                  </div>
                  <Table className="admin-table table-striped" variant={theme==='dark' ? 'dark' : undefined} responsive hover>
                    <thead><tr><th>#</th><th>Imagen</th><th>Título</th><th>Texto</th><th>Botones</th><th>Acciones</th></tr></thead>
                    <tbody>
                      {carousel.map((c, idx)=> (
                        <tr key={idx}>
                          <td>{idx+1}</td>
                          <td>{c.image ? <img src={c.image} alt="" style={{height:40}}/> : '-'}</td>
                          <td>{c.title||'-'}</td>
                          <td className="text-truncate" style={{maxWidth:260}}>{c.text||'-'}</td>
                          <td className="text-truncate" style={{maxWidth:260}}>{Array.isArray(c.buttons)&&c.buttons.length? c.buttons.map(b=>`${b.label} (${carCounts[b.id||'']||0})`).join(', '): '-'}</td>
                          <td className="d-flex gap-2">
                            <Button size="sm" variant="outline-info" onClick={()=>{ setCarEditIndex(idx); setCarForm({ image:c.image||'', title:c.title||'', text:c.text||'', buttonsText: (c.buttons||[]).map(b=>`${b.label}|${b.url}|${b.variant||'primary'}`).join('\n') }); setShowCarModal(true); }}>Editar</Button>
                            <Button size="sm" variant="outline-secondary" disabled={idx===0} onClick={()=>{ setCarousel(list=>{ const a=[...list]; [a[idx-1],a[idx]]=[a[idx],a[idx-1]]; return a; }); }}>Subir</Button>
                            <Button size="sm" variant="outline-secondary" disabled={idx===carousel.length-1} onClick={()=>{ setCarousel(list=>{ const a=[...list]; [a[idx+1],a[idx]]=[a[idx],a[idx+1]]; return a; }); }}>Bajar</Button>
                            <Button size="sm" variant="outline-danger" onClick={()=> setCarousel(list=> list.filter((_,i)=>i!==idx))}>Eliminar</Button>
                          </td>
                        </tr>
                      ))}
                      {carousel.length===0 && <tr><td colSpan="6" className="text-center text-muted">Sin slides</td></tr>}
                    </tbody>
                  </Table>
                  <div className="d-flex gap-2">
                    <Button size="sm" variant="primary" onClick={async()=>{ try{ await api.saveCarousel(carousel); const fresh = await api.getCarousel(); setCarousel(Array.isArray(fresh)?fresh:[]); alert('Carousel guardado'); }catch(err){ alert(err.message||String(err)); } }}>Guardar</Button>
                    <Button size="sm" variant="outline-secondary" onClick={async()=>{ try{ const [car, stats] = await Promise.all([api.getCarousel(), isAdmin ? api.getCarouselClickStats().catch(()=>null) : Promise.resolve(null)]); setCarousel(Array.isArray(car)?car:[]); if (stats && stats.counts) setCarCounts(stats.counts || {});}catch(err){ alert(err.message||String(err)); } }}>Recargar</Button>
                  </div>

                  <Modal show={showCarModal} onHide={()=>{ setShowCarModal(false); setCarEditIndex(-1); }}>
                    <Form onSubmit={async e=>{ e.preventDefault();
                      try {
                        const parsedButtons = String(carForm.buttonsText||'').split('\n').map(l=>l.trim()).filter(Boolean).map(line=>{
                          const [label,url,variant] = line.split('|'); return { label: (label||'').trim(), url:(url||'').trim(), variant:(variant||'primary').trim() };
                        }).filter(b=>b.label && b.url);
                        const cur = { image: carForm.image, title: carForm.title, text: carForm.text, buttons: parsedButtons };
                        setCarousel(list=>{
                          if (carEditIndex>=0) { const a=[...list]; a[carEditIndex]=cur; return a; }
                          return [...list, cur];
                        });
                        setShowCarModal(false); setCarEditIndex(-1);
                      } catch(err){ alert(err.message||String(err)); }
                    }}>
                      <Modal.Header closeButton><Modal.Title>Slide</Modal.Title></Modal.Header>
                      <Modal.Body>
                        <div className="row g-2">
                          <div className="col-12"><Form.Label>Imagen (URL)</Form.Label><Form.Control required value={carForm.image} onChange={e=>setCarForm({...carForm, image:e.target.value})} placeholder="https://..." /></div>
                          <div className="col-12"><Form.Label>Subir imagen</Form.Label><Form.Control type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{ const file=e.target.files&&e.target.files[0]; if (!file) return; try{ const res = await api.uploadCarouselImage(file); setCarForm(f=>({...f, image: res.url})); } catch(err){ alert(err.message||String(err)); } }} /></div>
                          <div className="col-12"><Form.Label>Título</Form.Label><Form.Control value={carForm.title} onChange={e=>setCarForm({...carForm, title:e.target.value})} /></div>
                          <div className="col-12"><Form.Label>Texto</Form.Label><Form.Control as="textarea" rows={3} value={carForm.text} onChange={e=>setCarForm({...carForm, text:e.target.value})} /></div>
                          <div className="col-12"><Form.Label>Botones (uno por línea: label|url|variant)</Form.Label><Form.Control as="textarea" rows={4} placeholder="Contactar|/contacto|primary\nWhatsApp|https://wa.me/xxxxx|success" value={carForm.buttonsText} onChange={e=>setCarForm({...carForm, buttonsText:e.target.value})} /></div>
                        </div>
                      </Modal.Body>
                      <Modal.Footer>
                        <Button variant="secondary" onClick={()=>setShowCarModal(false)}>Cancelar</Button>
                        <Button type="submit" variant="primary">Aceptar</Button>
                      </Modal.Footer>
                    </Form>
                  </Modal>
                </div>
              )}
            </Tab>
        </Tabs>
      )}
    </Container>
  );
};
