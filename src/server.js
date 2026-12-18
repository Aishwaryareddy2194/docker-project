const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

const initial = {
  services: [
    { id: 'svc-1', name: 'API Gateway', environment: 'Production', status: 'Healthy', cpu: 32, memory: 58, region: 'ap-south-1' },
    { id: 'svc-2', name: 'Authentication', environment: 'Production', status: 'Healthy', cpu: 24, memory: 46, region: 'ap-south-1' },
    { id: 'svc-3', name: 'Payment Service', environment: 'Production', status: 'Degraded', cpu: 78, memory: 81, region: 'ap-south-1' },
    { id: 'svc-4', name: 'User Database', environment: 'Production', status: 'Healthy', cpu: 41, memory: 63, region: 'ap-south-1' }
  ],
  deployments: [
    { id: 'dep-1', service: 'API Gateway', version: 'v2.8.1', environment: 'Production', status: 'Successful', createdAt: new Date(Date.now() - 3600000).toISOString() },
    { id: 'dep-2', service: 'Payment Service', version: 'v1.14.0', environment: 'Production', status: 'In progress', createdAt: new Date(Date.now() - 7200000).toISOString() }
  ],
  events: [
    { id: 'evt-1', type: 'warning', message: 'Payment Service response time is above threshold', createdAt: new Date(Date.now() - 600000).toISOString() },
    { id: 'evt-2', type: 'success', message: 'API Gateway deployment completed successfully', createdAt: new Date(Date.now() - 3600000).toISOString() },
    { id: 'evt-3', type: 'info', message: 'CloudPulse monitoring started', createdAt: new Date(Date.now() - 7200000).toISOString() }
  ]
};

function loadStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2));
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (err) {
    console.error('Could not load data store:', err);
    return structuredClone(initial);
  }
}
let store = loadStore();
function save() { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2)); }
function log(type, message) { store.events.unshift({ id: `evt-${Date.now()}`, type, message, createdAt: new Date().toISOString() }); store.events = store.events.slice(0, 100); }
function clean(value, max = 80) { return String(value ?? '').trim().slice(0, max); }

app.get('/api/health', (_req, res) => res.json({ status: 'ok', uptime: Math.round(process.uptime()) }));
app.get('/api/overview', (_req, res) => res.json({ requests: '2.4M', availability: '99.96%', latency: 102, incidents: store.services.filter(s => s.status !== 'Healthy').length, services: store.services.length, deployments: store.deployments.length }));
app.get('/api/services', (_req, res) => res.json(store.services));
app.post('/api/services', (req, res) => {
  const name = clean(req.body.name);
  if (!name) return res.status(400).json({ error: 'Service name is required' });
  const service = { id: `svc-${Date.now()}`, name, environment: clean(req.body.environment || 'Development'), status: clean(req.body.status || 'Healthy'), cpu: 0, memory: 0, region: clean(req.body.region || 'ap-south-1') };
  store.services.push(service); log('success', `Service ${name} was added`); save(); res.status(201).json(service);
});
app.put('/api/services/:id', (req, res) => {
  const service = store.services.find(s => s.id === req.params.id);
  if (!service) return res.status(404).json({ error: 'Service not found' });
  if (req.body.name !== undefined) service.name = clean(req.body.name);
  if (req.body.environment !== undefined) service.environment = clean(req.body.environment);
  if (req.body.status !== undefined && ['Healthy', 'Degraded', 'Offline'].includes(req.body.status)) service.status = req.body.status;
  if (req.body.region !== undefined) service.region = clean(req.body.region);
  log('info', `Service ${service.name} was updated`); save(); res.json(service);
});
app.delete('/api/services/:id', (req, res) => {
  const index = store.services.findIndex(s => s.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Service not found' });
  const [removed] = store.services.splice(index, 1); log('warning', `Service ${removed.name} was deleted`); save(); res.json({ deleted: removed.id });
});
app.get('/api/deployments', (_req, res) => res.json(store.deployments));
app.post('/api/deployments', (req, res) => {
  const service = clean(req.body.service); const version = clean(req.body.version);
  if (!service || !version) return res.status(400).json({ error: 'Service and version are required' });
  const deployment = { id: `dep-${Date.now()}`, service, version, environment: clean(req.body.environment || 'Production'), status: 'In progress', createdAt: new Date().toISOString() };
  store.deployments.unshift(deployment); log('info', `Deployment ${version} for ${service} was created`); save(); res.status(201).json(deployment);
});
app.patch('/api/deployments/:id', (req, res) => {
  const deployment = store.deployments.find(d => d.id === req.params.id);
  if (!deployment) return res.status(404).json({ error: 'Deployment not found' });
  if (!['Successful', 'Failed', 'In progress'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid deployment status' });
  deployment.status = req.body.status; log(req.body.status === 'Failed' ? 'warning' : 'success', `Deployment ${deployment.version} marked ${deployment.status.toLowerCase()}`); save(); res.json(deployment);
});
app.delete('/api/deployments/:id', (req, res) => {
  const index = store.deployments.findIndex(d => d.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Deployment not found' });
  const [removed] = store.deployments.splice(index, 1); log('warning', `Deployment ${removed.version} was deleted`); save(); res.json({ deleted: removed.id });
});
app.get('/api/events', (_req, res) => res.json(store.events));
app.delete('/api/events', (_req, res) => { store.events = []; save(); res.json({ cleared: true }); });
app.use('/api', (_req, res) => res.status(404).json({ error: 'API endpoint not found' }));
app.listen(PORT, '0.0.0.0', () => console.log(`CloudPulse listening on port ${PORT}`));
