export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { subdomain, access_token } = req.query;

  if (!subdomain || !access_token) {
    return res.status(400).json({ 
      success: false,
      error: 'Parâmetros obrigatórios: subdomain e access_token' 
    });
  }

  try {
    const cleanSubdomain = subdomain
      .replace('https://', '')
      .replace('http://', '')
      .replace('/api', '')
      .replace('/v4', '')
      .trim();

    const baseUrl = `https://${cleanSubdomain}/api/v4`;
    
    const allLeads = [];
    let page = 1;
    let hasMorePages = true;
    const limit = 250;

    while (hasMorePages && page <= 20) {
      const leadsUrl = `${baseUrl}/leads?limit=${limit}&page=${page}&with=contacts`;
      
      const response = await fetch(leadsUrl, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        return res.status(response.status).json({ 
          success: false,
          error: `Erro do Kommo: ${response.status}`,
          details: errorText 
        });
      }

      const data = await response.json();
      
      if (data._embedded && data._embedded.leads) {
        const leadsPage = data._embedded.leads;
        allLeads.push(...leadsPage);
        hasMorePages = data._links && data._links.next;
        page++;
      } else {
        hasMorePages = false;
      }

      await new Promise(resolve => setTimeout(resolve, 200));
    }

    const pipelinesResponse = await fetch(`${baseUrl}/leads/pipelines`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${access_token}`,
        'Content-Type': 'application/json'
      }
    });

    let pipelineMap = {};
    let statusMap = {};

    if (pipelinesResponse.ok) {
      const pipelinesData = await pipelinesResponse.json();
      
      if (pipelinesData._embedded && pipelinesData._embedded.pipelines) {
        pipelinesData._embedded.pipelines.forEach(pipeline => {
          pipelineMap[pipeline.id] = pipeline.name;
          
          if (pipeline._embedded && pipeline._embedded.statuses) {
            pipeline._embedded.statuses.forEach(status => {
              statusMap[status.id] = status.name;
            });
          }
        });
      }
    }

    return res.status(200).json({
      success: true,
      total: allLeads.length,
      leads: allLeads,
      pipelines: pipelineMap,
      statuses: statusMap,
      timestamp: new Date().toISOString(),
      subdomain: cleanSubdomain
    });

  } catch (error) {
    return res.status(500).json({ 
      success: false,
      error: error.message,
      stack: error.stack
    });
  }
}