// Modal Management Functions (Global scope so onclick can reach them)
function openModal(id) {
    document.getElementById('modal-overlay').classList.add('active');
    document.getElementById(id).classList.add('active');
}

function closeAllModals() {
    document.getElementById('modal-overlay').classList.remove('active');
    const modals = document.querySelectorAll('.custom-modal');
    modals.forEach(m => m.classList.remove('active'));
}

document.addEventListener('DOMContentLoaded', () => {
    let historyChart = null;

    // -----------------------------------------
    // 1. Setup 3D Globe
    // -----------------------------------------
    const globeContainer = document.getElementById('globeViz');
    
    // Initialize Globe
    const world = Globe()(globeContainer)
      .globeImageUrl('https://unpkg.com/three-globe/example/img/earth-night.jpg')
      .backgroundImageUrl('https://unpkg.com/three-globe/example/img/night-sky.png')
      .showAtmosphere(true)
      .atmosphereColor('#3a228a')
      .atmosphereAltitude(0.2)
      .backgroundColor('rgba(0,0,0,0)'); // Transparent so CSS background shows

    // Set initial position (View full earth)
    world.pointOfView({ lat: 20, lng: 0, altitude: 2.5 });

    // Update coordinates on globe click
    world.onGlobeClick(({ lat, lng }) => {
        document.getElementById('coord-lat').textContent = lat.toFixed(6);
        document.getElementById('coord-lon').textContent = lng.toFixed(6);
    });

    // Auto-rotate
    world.controls().autoRotate = true;
    world.controls().autoRotateSpeed = 0.5;
    world.controls().enableZoom = true;
    world.controls().enableRotate = true;

    // Handle window resize
    window.addEventListener('resize', () => {
        world.width(window.innerWidth).height(window.innerHeight);
    });

    // -----------------------------------------
    // 2. Setup Clock
    // -----------------------------------------
    function updateClock() {
        const now = new Date();
        const str = now.toLocaleString('en-GB', { 
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
        document.getElementById('time-display').textContent = str.replace(',', '');
    }
    setInterval(updateClock, 1000);
    updateClock();

    // -----------------------------------------
    // 3. Form & API Handling
    // -----------------------------------------
    const form = document.getElementById('prediction-form');
    const apiSourceSelect = document.getElementById('api_source');
    const apiKeyInput = document.getElementById('api_key');
    const errorMsg = document.getElementById('error-message');
    const submitBtn = document.getElementById('submit-btn');

    // Toggle API Key input
    apiSourceSelect.addEventListener('change', (e) => {
        apiKeyInput.style.display = e.target.value === 'OpenAQ' ? 'block' : 'none';
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        errorMsg.style.display = 'none';
        submitBtn.style.opacity = '0.5';
        submitBtn.disabled = true;

        const payload = {
            city: document.getElementById('city').value.trim(),
            api_source: apiSourceSelect.value,
            api_key: apiKeyInput.value.trim()
        };

        try {
            const response = await fetch('/api/predict', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || 'Failed to fetch prediction.');
            }
            
            updateUI(data);
            updateGlobe(data);
            
        } catch (error) {
            errorMsg.textContent = error.message;
            errorMsg.style.display = 'block';
        } finally {
            submitBtn.style.opacity = '1';
            submitBtn.disabled = false;
        }
    });

    // -----------------------------------------
    // 4. Update UI
    // -----------------------------------------
    function updateUI(data) {
        // Location & Time
        document.getElementById('loc-name').textContent = data.city;
        
        // AQI Score
        document.getElementById('aqi-score').textContent = data.aqi;
        
        // Set CSS Variables for Colors
        document.documentElement.style.setProperty('--current-aqi-color', data.color);
        const rgb = hexToRgb(data.color);
        if(rgb) {
            document.documentElement.style.setProperty('--current-aqi-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`);
        }

        // Pollutants
        document.getElementById('dom-pol').textContent = data.dominant_pollutant.toUpperCase();
        
        const pGrid = document.getElementById('pollutant-grid');
        pGrid.innerHTML = '';
        const labels = {'pm2_5': 'PM2.5', 'pm10': 'PM10', 'no2': 'NO₂', 'so2': 'SO₂', 'co': 'CO', 'o3': 'O₃'};
        for (const [key, val] of Object.entries(data.pollutants)) {
            pGrid.innerHTML += `
                <div class="p-min">
                    <span>${labels[key] || key}</span>
                    <strong style="color: white;">${Number(val).toFixed(1)}</strong>
                </div>
            `;
        }

        // Risk Panel
        document.getElementById('risk-score').textContent = data.category;
        document.getElementById('risk-score').style.color = data.color;
        document.getElementById('risk-desc').textContent = data.health_impact;
        
        document.getElementById('precautions-info').style.display = 'flex';
        document.getElementById('precautions-text').textContent = data.precautions;

        // Coordinates
        document.getElementById('coord-lat').textContent = Number(data.lat).toFixed(6);
        document.getElementById('coord-lon').textContent = Number(data.lon).toFixed(6);

        // Chart
        document.getElementById('chart-panel').style.display = 'block';
        updateChart(data.history, data.color);
    }

    // -----------------------------------------
    // 5. Update Globe Marker
    // -----------------------------------------
    function updateGlobe(data) {
        if(data.lat === 0 && data.lon === 0) return; // Ignore if no coords

        // Create marker data
        const marker = {
            lat: data.lat,
            lng: data.lon,
            size: 0.1,
            color: data.color,
            label: `${data.city} (AQI: ${data.aqi})`
        };

        // Pause auto-rotation temporarily to focus
        world.controls().autoRotate = false;

        // Fly to location
        world.pointOfView({
            lat: data.lat,
            lng: data.lon,
            altitude: 0.8
        }, 2000); // 2 seconds animation

        // Add rings/markers
        world
            .htmlElementsData([marker])
            .htmlElement(d => {
                const el = document.createElement('div');
                el.innerHTML = `
                    <div style="
                        background: rgba(20,24,32,0.8);
                        border: 1px solid rgba(255,255,255,0.2);
                        padding: 8px 12px;
                        border-radius: 8px;
                        color: white;
                        font-family: Inter, sans-serif;
                        font-size: 12px;
                        pointer-events: auto;
                        box-shadow: 0 4px 12px rgba(0,0,0,0.5);
                        transform: translate(-50%, -100%);
                        margin-top: -15px;
                        white-space: nowrap;
                    ">
                        <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                            <span style="width:10px; height:10px; border-radius:50%; background:${d.color}; display:inline-block;"></span>
                            <strong>${data.city.split(',')[0]}</strong>
                        </div>
                        <span style="color: #9ca3af;">AQI: </span><span style="color:${d.color}; font-weight:bold;">${data.aqi} - ${data.category}</span>
                    </div>
                    <div style="
                        width: 20px; height: 20px;
                        background: radial-gradient(circle, ${d.color} 0%, transparent 70%);
                        border-radius: 50%;
                        position: absolute;
                        bottom: -10px;
                        left: -10px;
                        animation: pulse 2s infinite;
                    "></div>
                `;
                return el;
            });
            
        // Resume rotation after flying
        setTimeout(() => {
            world.controls().autoRotate = true;
        }, 5000);
    }

    function updateChart(historyData, color) {
        const ctx = document.getElementById('historyChart').getContext('2d');
        const fallback = document.getElementById('chart-fallback');
        
        if (historyChart) {
            historyChart.destroy();
        }

        if (!historyData || historyData.length === 0) {
            document.getElementById('historyChart').style.display = 'none';
            fallback.style.display = 'flex';
            return;
        }

        document.getElementById('historyChart').style.display = 'block';
        fallback.style.display = 'none';

        const labels = historyData.map(d => {
            const date = new Date(d.time);
            return date.getHours() + ':00';
        });
        const values = historyData.map(d => d.aqi);

        const gradient = ctx.createLinearGradient(0, 0, 0, 140);
        const rgb = hexToRgb(color) || {r:59, g:130, b:246};
        gradient.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.5)`);
        gradient.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.0)`);

        historyChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Predicted AQI',
                    data: values,
                    borderColor: color,
                    backgroundColor: gradient,
                    borderWidth: 2,
                    pointBackgroundColor: color,
                    pointBorderColor: '#fff',
                    pointRadius: 2,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { color: '#94a3b8', maxTicksLimit: 6 }
                    },
                    y: {
                        grid: { color: 'rgba(255,255,255,0.05)' },
                        ticks: { color: '#94a3b8' },
                        beginAtZero: true
                    }
                }
            }
        });
    }

    // Helper
    function hexToRgb(hex) {
        var result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? {
            r: parseInt(result[1], 16),
            g: parseInt(result[2], 16),
            b: parseInt(result[3], 16)
        } : null;
    }
});

// Add keyframes for marker pulse dynamically
const style = document.createElement('style');
style.innerHTML = `
@keyframes pulse {
    0% { transform: scale(1); opacity: 0.8; }
    50% { transform: scale(2); opacity: 0; }
    100% { transform: scale(1); opacity: 0; }
}
`;
document.head.appendChild(style);
