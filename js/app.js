// --- DATABASE (Local Storage) ---
const db = {
    get: (key) => { try { return JSON.parse(localStorage.getItem('enna_' + key)) || []; } catch (e) { return []; } },
    set: (key, val) => localStorage.setItem('enna_' + key, JSON.stringify(val)),
    getCompany: () => { try { return JSON.parse(localStorage.getItem('enna_company')) || null; } catch (e) { return null; } },
    setCompany: (val) => localStorage.setItem('enna_company', JSON.stringify(val))
};

// All 47 Kenyan Counties
const COUNTIES = [
    "Baringo", "Bomet", "Bungoma", "Busia", "Elgeyo-Marakwet", "Embu", "Garissa", "Homa Bay", "Isiolo", "Kajiado",
    "Kakamega", "Kericho", "Kiambu", "Kilifi", "Kirinyaga", "Kisii", "Kisumu", "Kitui", "Kwale", "Laikipia",
    "Lamu", "Machakos", "Makueni", "Mandera", "Marsabit", "Meru", "Migori", "Mombasa", "Murang'a", "Nairobi",
    "Nakuru", "Nandi", "Narok", "Nyamira", "Nyandarua", "Nyeri", "Samburu", "Siaya", "Taita-Taveta", "Tana River",
    "Tharaka-Nithi", "Trans Nzoia", "Turkana", "Uasin Gishu", "Vihiga", "Wajir", "West Pokot"
];

const PLACEHOLDER_IMG = "img/bus 1.jpeg";

// Compare place names ignoring case and extra spaces ("nairobi " matches "Nairobi")
function sameText(a, b) {
    return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
}

// Safely get a bus image (stored image, or placeholder if missing / imageDB unavailable)
async function getBusImage(bus) {
    try {
        if (bus.image === 'INDEXEDDB') {
            return (await imageDB.getImage(bus.id)) || PLACEHOLDER_IMG;
        }
        return bus.image || PLACEHOLDER_IMG;
    } catch (e) {
        return PLACEHOLDER_IMG;
    }
}

// --- PASSWORD TOGGLE ---
function togglePasswordVisibility(inputId, iconElement) {
    const input = document.getElementById(inputId);
    if (input.type === "password") {
        input.type = "text";
        iconElement.classList.remove("fa-eye");
        iconElement.classList.add("fa-eye-slash");
    } else {
        input.type = "password";
        iconElement.classList.remove("fa-eye-slash");
        iconElement.classList.add("fa-eye");
    }
}

// --- CUSTOMER LOGIC ---
function initCustomer() {
    renderFleet();
    populateSearch();

    // Run a saved search (set by the home page) when we land on fleet.html
    if (window.location.pathname.includes('fleet')) {
        const from = localStorage.getItem('search_from');
        const to = localStorage.getItem('search_to');
        const date = localStorage.getItem('search_date');
        if (from && to) {
            localStorage.removeItem('search_from');
            localStorage.removeItem('search_to');
            localStorage.removeItem('search_date');
            searchTrips(from, to, date);
        }
    }

    const burger = document.getElementById('burger');
    if (burger) {
        burger.addEventListener('click', () => {
            document.getElementById('nav').classList.toggle('active');
        });
    }
}

function searchFromHome(dest) {
    localStorage.setItem('search_from', 'Nairobi');
    localStorage.setItem('search_to', dest);
    localStorage.setItem('search_date', '');
    window.location.href = 'fleet.html';
}

async function renderFleet() {
    const grid = document.getElementById('fleetGrid');
    if (!grid) return;

    const buses = db.get('buses');
    if (buses.length === 0) {
        grid.innerHTML = '<p style="color: var(--accent); text-align: center; width: 100%; grid-column: 1/-1;">No buses in the fleet yet. Please check back later or contact the admin.</p>';
        return;
    }

    grid.innerHTML = '';
    const trips = db.get('trips');

    for (const bus of buses) {
        const imgSrc = await getBusImage(bus);
        const tripCount = trips.filter(t => t.busId === bus.id).length;

        const card = document.createElement('div');
        card.className = 'card';
        card.style.cursor = 'pointer';
        card.title = 'Click to book this bus';
        card.onclick = () => selectBus(bus.id);
        card.innerHTML = `
            <img src="${imgSrc}" alt="${bus.name}" style="object-fit:cover;" onerror="this.src='${PLACEHOLDER_IMG}'">
            <div>
                <h3>${bus.name}</h3>
                <p>${bus.type} | ${bus.capacity} Seats</p>
                <p style="color:var(--accent); font-weight:bold; margin-top:6px;">${tripCount > 0
                    ? `${tripCount} trip${tripCount > 1 ? 's' : ''} scheduled · Click to book`
                    : 'No trips scheduled yet'}</p>
            </div>
        `;
        grid.appendChild(card);
    }
}

// Clicking a bus on the fleet page: go straight to booking its trip,
// or let the passenger pick when the bus has several trips.
function selectBus(busId) {
    const buses = db.get('buses');
    const bus = buses.find(b => b.id === busId);
    const trips = db.get('trips').filter(t => t.busId === busId);

    if (trips.length === 0) {
        alert(`${bus ? bus.name : 'This bus'} has no trips scheduled yet. Please check back later or try another bus.`);
        return;
    }
    if (trips.length === 1) {
        window.location.href = `booking.html?trip=${trips[0].id}`;
        return;
    }

    const results = document.getElementById('results');
    if (!results) { window.location.href = 'booking.html'; return; }
    renderTripResults(trips, `Trips for ${bus ? bus.name : 'this bus'}`);
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function populateSearch() {
    const from = document.getElementById('from');
    const to = document.getElementById('to');
    if (!from || !to) return;

    const options = COUNTIES.map(c => `<option value="${c}">${c}</option>`).join('');
    from.innerHTML = options;
    to.innerHTML = options;

    from.value = "Nairobi";
    to.value = "Mombasa";
}

// Draw trip cards into #results (used by search and by clicking a bus)
async function renderTripResults(trips, heading, notice) {
    const results = document.getElementById('results');
    if (!results) return;
    const buses = db.get('buses');
    const bookings = db.get('bookings');

    results.innerHTML = '';
    if (notice) {
        const n = document.createElement('p');
        n.style.cssText = 'margin-bottom:15px; padding:12px 16px; background:var(--tint); border:1px solid var(--tint-line); border-radius:10px;';
        n.textContent = notice;
        results.appendChild(n);
    }
    if (heading) {
        const h = document.createElement('h3');
        h.style.marginBottom = '15px';
        h.textContent = heading;
        results.appendChild(h);
    }

    for (const trip of trips) {
        const bus = buses.find(b => b.id === trip.busId) || { name: 'Unknown Bus', image: PLACEHOLDER_IMG, capacity: 40 };
        const bookedSeats = bookings.filter(b => b.tripId === trip.id).length;
        const available = (bus.capacity || 40) - bookedSeats;
        const imgSrc = await getBusImage(bus);

        const card = document.createElement('div');
        card.className = 'card';
        card.style = 'display:flex; flex-direction:row; align-items:center; margin-bottom:20px; cursor:default;';
        card.innerHTML = `
            <img src="${imgSrc}" style="width:250px; height:150px; border-radius:8px 0 0 8px; object-fit:cover;" onerror="this.src='${PLACEHOLDER_IMG}'">
            <div style="flex:1; padding:20px;">
                <h3>${trip.from} to ${trip.to}</h3>
                <p style="color:#666; margin: 5px 0;"><i class="fa-regular fa-clock"></i> <b>${trip.time}</b> | ${trip.date} | ${bus.name}</p>
                <p style="font-size:1.1rem;">Fare: <b>KES ${trip.fare}</b> | <span style="color:var(--accent); font-weight: bold;">${available} seats left</span></p>
            </div>
            <div style="padding:20px;">
                <button class="btn" onclick="window.location.href='booking.html?trip=${trip.id}'">Select Seats</button>
            </div>
        `;
        results.appendChild(card);
    }
}

// Show a message inside the results area, with the routes that do have trips
function showNoResults(message, trips) {
    const results = document.getElementById('results');
    if (!results) return;
    results.innerHTML = '';

    const p = document.createElement('p');
    p.style.cssText = 'padding:16px 20px; background:var(--tint); border:1px solid var(--tint-line); border-radius:12px;';
    p.textContent = message;
    results.appendChild(p);

    const seen = {};
    const routes = [];
    trips.forEach(t => {
        const key = t.from + '|' + t.to;
        if (!seen[key]) { seen[key] = true; routes.push(t); }
    });
    if (routes.length) {
        const label = document.createElement('p');
        label.style.cssText = 'margin:18px 0 8px; font-weight:700;';
        label.textContent = 'Routes with scheduled trips:';
        results.appendChild(label);

        const wrap = document.createElement('div');
        wrap.className = 'routes';
        wrap.style.marginTop = '0';
        routes.forEach(t => {
            const pill = document.createElement('button');
            pill.className = 'pill';
            pill.style.cursor = 'pointer';
            pill.textContent = `${t.from} – ${t.to}`;
            pill.onclick = () => searchTrips(t.from, t.to, '');
            wrap.appendChild(pill);
        });
        results.appendChild(wrap);
    }
}

async function searchTrips(from, to, date) {
    const results = document.getElementById('results');
    if (!results) return;

    if (sameText(from, to)) {
        alert("Departure and Destination cannot be the same county.");
        return;
    }

    const buses = db.get('buses');
    const allTrips = db.get('trips');
    const routeTrips = allTrips.filter(t => sameText(t.from, from) && sameText(t.to, to));
    const matches = date ? routeTrips.filter(t => t.date === date) : routeTrips;

    if (matches.length > 0) {
        await renderTripResults(matches, `${from} to ${to}`);
        return;
    }

    if (buses.length === 0) {
        showNoResults('No buses have been registered yet. Please check back later.', []);
    } else if (routeTrips.length > 0) {
        // Route exists, but not on the chosen date: show the other dates
        await renderTripResults(routeTrips, `${from} to ${to}`,
            `No trips on ${date} for this route. Here are the other dates available.`);
    } else {
        showNoResults(`No trips are scheduled from ${from} to ${to} yet. Try one of the routes below, or browse the buses and click one to book.`, allTrips);
    }
}

// --- BOOKING PAGE LOGIC ---
let currentTrip = null;
let selectedSeats = [];

async function initBookingPage() {
    const burger = document.getElementById('burger');
    if (burger) {
        burger.addEventListener('click', () => {
            document.getElementById('nav').classList.toggle('active');
        });
    }

    const params = new URLSearchParams(window.location.search);
    const tripId = params.get('trip');

    const allBuses = db.get('buses');
    if (allBuses.length === 0) {
        alert("⚠️ No buses have been registered in the system yet. Booking is currently unavailable. Please contact the administrator.");
        document.getElementById('booking-content').innerHTML = '<div style="text-align:center; padding: 50px;"><h2>No Buses Available</h2><p>Please check back later once the admin has registered buses.</p><a href="index.html" class="btn">Go Home</a></div>';
        return;
    }

    if (localStorage.getItem('new_bus_added') === 'true') {
        alert("🚌 A new bus has been added to the system! You can now book it below.");
        localStorage.removeItem('new_bus_added');
    }

    if (!tripId) {
        const allTrips = db.get('trips');
        const busContainer = document.getElementById('trip-list-container');

        if (allTrips.length === 0) {
            busContainer.innerHTML = '<p style="text-align:center;">No trips have been scheduled yet. Please check back later.</p>';
            document.getElementById('seat-map-section').style.display = 'none';
            document.getElementById('passenger-section').style.display = 'none';
            document.getElementById('receipt-section').style.display = 'none';
            return;
        }

        busContainer.innerHTML = '<div class="grid" id="booking-trip-grid"></div>';
        const tripGrid = document.getElementById('booking-trip-grid');
        const allBookings = db.get('bookings');

        for (const t of allTrips) {
            const bus = allBuses.find(b => b.id === t.busId) || { name: 'Unknown', image: PLACEHOLDER_IMG, capacity: 40 };
            const booked = allBookings.filter(b => b.tripId === t.id).length;
            const available = (bus.capacity || 40) - booked;
            const imgSrc = await getBusImage(bus);

            const card = document.createElement('div');
            card.className = 'card';
            card.style = 'cursor: pointer;';
            card.onclick = () => window.location.href = `booking.html?trip=${t.id}`;
            card.innerHTML = `
                <img src="${imgSrc}" alt="${bus.name}" style="object-fit:cover;" onerror="this.src='${PLACEHOLDER_IMG}'">
                <div>
                    <h3>${t.from} → ${t.to}</h3>
                    <p>${t.date} at ${t.time}</p>
                    <p><b>KES ${t.fare}</b> | ${available} seats left</p>
                </div>
            `;
            tripGrid.appendChild(card);
        }

        document.getElementById('seat-map-section').style.display = 'none';
        document.getElementById('passenger-section').style.display = 'none';
        document.getElementById('receipt-section').style.display = 'none';
        return;
    }

    document.getElementById('trip-list-container').style.display = 'none';
    document.getElementById('seat-map-section').style.display = 'block';
    document.getElementById('passenger-section').style.display = 'block';
    document.getElementById('receipt-section').style.display = 'block';

    currentTrip = db.get('trips').find(t => t.id === tripId);
    if (!currentTrip) { alert('Trip not found'); window.location.href = 'booking.html'; return; }

    const bus = allBuses.find(b => b.id === currentTrip.busId);
    if (!bus) { alert('Bus not found'); window.location.href = 'booking.html'; return; }

    document.getElementById('trip-summary-title').innerText = `${currentTrip.from} to ${currentTrip.to} | ${bus.name} (${bus.reg})`;
    document.getElementById('r-route').innerText = `${currentTrip.from} - ${currentTrip.to}`;
    document.getElementById('r-time').innerText = `${currentTrip.date} at ${currentTrip.time}`;
    document.getElementById('r-price').innerText = `KES ${currentTrip.fare}`;

    const seatMap = document.getElementById('seat-map-container');
    const bookedSeats = db.get('bookings').filter(b => b.tripId === tripId).map(b => String(b.seat));
    const perRow = parseInt(bus.seatsPerRow, 10);
    const capacity = parseInt(bus.capacity, 10);

    let seatHTML = '';
    for (let i = 1; i <= capacity; i++) {
        const isBooked = bookedSeats.includes(i.toString());
        seatHTML += `<div class="seat ${isBooked ? 'booked' : ''}" data-seat="${i}" onclick="toggleSeat(this, ${isBooked})">${i}</div>`;
        if (perRow === 4 && i % 2 === 0 && i % 4 !== 0 && i !== capacity) {
            seatHTML += `<div class="seat aisle"></div>`;
        }
    }
    seatMap.innerHTML = seatHTML;
}

function toggleSeat(element, isBooked) {
    if (isBooked) return;
    const seatNum = element.getAttribute('data-seat');
    if (element.classList.contains('selected')) {
        element.classList.remove('selected');
        selectedSeats = selectedSeats.filter(s => s !== seatNum);
    } else {
        element.classList.add('selected');
        selectedSeats.push(seatNum);
    }
    updateReceipt();
}

function updateReceipt() {
    document.getElementById('r-seats').innerText = selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None';
    document.getElementById('r-total').innerText = `KES ${selectedSeats.length * Number(currentTrip.fare)}`;
}

function submitBooking() {
    const name = document.getElementById('pName').value.trim();
    const phone = document.getElementById('pPhone').value.trim();

    if (selectedSeats.length === 0) { alert('Please select at least one seat.'); return; }
    if (!name || !phone) { alert('Please fill in your name and phone number.'); return; }

    const bookings = db.get('bookings');

    // Guard against double booking (e.g. booked in another tab since page load)
    const taken = bookings.filter(b => b.tripId === currentTrip.id).map(b => String(b.seat));
    const clash = selectedSeats.filter(s => taken.includes(s));
    if (clash.length) {
        alert(`Seat(s) ${clash.join(', ')} were just booked by someone else. Please choose different seats.`);
        window.location.reload();
        return;
    }

    selectedSeats.forEach((seat, idx) => {
        const ref = 'ENN-' + Date.now().toString().slice(-6) + idx + Math.floor(Math.random() * 10);
        bookings.push({ id: ref, tripId: currentTrip.id, seat: seat, name: name, phone: phone, status: 'Confirmed' });
    });
    db.set('bookings', bookings);

    alert(`✅ Booking Successful!\n\nPassenger: ${name}\nSeats: ${selectedSeats.join(', ')}\n\nYour booking has been confirmed.`);
    window.location.href = 'index.html';
}

// --- ADMIN LOGIC ---
function initAdmin() {
    const company = db.getCompany();
    const gate = document.getElementById('gate');
    const gf = document.getElementById('gf');
    const sf = document.getElementById('sf');

    if (!gate) return;

    if (company) {
        // Already logged in this browser session -> straight to dashboard
        if (sessionStorage.getItem('enna_session') === '1') {
            gate.style.display = 'none';
            document.getElementById('dashboard').style.display = 'block';
            loadAdminDashboard();
            return;
        }

        gate.style.display = 'flex';
        gf.style.display = 'block';
        document.getElementById('gcn').innerText = company.name;

        gf.onsubmit = (e) => {
            e.preventDefault();
            const email = document.getElementById('lem').value.trim().toLowerCase();
            const okEmail = !company.email || email === String(company.email).toLowerCase();
            const pass = document.getElementById('pw').value;
            const isExtraAdmin = db.get('admins').some(a => String(a.email).toLowerCase() === email && a.password === pass);
            document.getElementById('gok').innerText = '';
            if ((okEmail && pass === company.password) || isExtraAdmin) {
                sessionStorage.setItem('enna_session', '1');
                gate.style.display = 'none';
                document.getElementById('dashboard').style.display = 'block';
                loadAdminDashboard();
            } else {
                document.getElementById('ge').innerText = 'Incorrect email or password. Try again.';
            }
        };

        // --- Register an additional administrator (company already exists) ---
        document.querySelectorAll('.co-only').forEach(el => {
            el.style.display = 'none';
            el.querySelectorAll('input').forEach(i => { i.required = false; });
        });
        document.getElementById('sfTitle').innerText = 'Register as an administrator';
        document.getElementById('sfDesc').innerText = 'Create your own administrator login for ' + company.name + '.';
        document.getElementById('sfBtn').innerText = 'Create admin account';
        document.getElementById('loginLinkWrap').style.display = 'block';

        document.getElementById('showRegister').onclick = (e) => {
            e.preventDefault();
            gf.style.display = 'none';
            sf.style.display = 'block';
        };
        document.getElementById('showLogin').onclick = (e) => {
            e.preventDefault();
            sf.style.display = 'none';
            gf.style.display = 'block';
        };

        sf.onsubmit = (e) => {
            e.preventDefault();
            const err = document.getElementById('serr');
            err.innerText = '';
            const email = document.getElementById('sem').value.trim().toLowerCase();
            const pass = document.getElementById('sp').value;
            const pass2 = document.getElementById('sp2').value;
            if (pass !== pass2) { err.innerText = 'Passwords do not match'; return; }

            const admins = db.get('admins');
            const taken = admins.some(a => String(a.email).toLowerCase() === email) ||
                          (company.email && String(company.email).toLowerCase() === email);
            if (taken) { err.innerText = 'An administrator with this email already exists. Please log in.'; return; }

            admins.push({
                name: document.getElementById('sn').value,
                email: document.getElementById('sem').value.trim(),
                phone: document.getElementById('sph').value,
                location: document.getElementById('sa').value,
                password: pass
            });
            db.set('admins', admins);

            sf.reset();
            sf.style.display = 'none';
            gf.style.display = 'block';
            document.getElementById('ge').innerText = '';
            document.getElementById('lem').value = email;
            document.getElementById('gok').innerText = '✅ Account created. Log in with your email and password.';
        };
    } else {
        gate.style.display = 'flex';
        sf.style.display = 'block';

        sf.onsubmit = (e) => {
            e.preventDefault();
            const pass = document.getElementById('sp').value;
            const pass2 = document.getElementById('sp2').value;
            if (pass !== pass2) { document.getElementById('serr').innerText = 'Passwords do not match'; return; }

            const newCompany = {
                name: document.getElementById('sc').value,
                reg: document.getElementById('sr').value,
                admin: document.getElementById('sn').value,
                email: document.getElementById('sem').value,
                phone: document.getElementById('sph').value,
                location: document.getElementById('sa').value,
                password: pass
            };
            db.setCompany(newCompany);
            sessionStorage.setItem('enna_session', '1');
            location.reload();
        };
    }
}

function loadAdminDashboard() {
    const company = db.getCompany();
    document.getElementById('cn').innerText = company.name;
    document.getElementById('busF').onsubmit = addBus;
    document.getElementById('tripF').onsubmit = addTrip;
    updateStats();
    renderAdminTables();
}

async function addBus(e) {
    e.preventDefault();
    const form = e.target;
    const file = document.getElementById('bimg').files[0];
    const msg = document.getElementById('bm');
    if (!file) { alert("Please select an image for the bus."); return; }

    msg.className = 'msg ok';
    msg.innerText = '⏳ Processing image, please wait...';
    const busId = 'b' + Date.now();

    try {
        const compressed = await imageDB.compressImage(file); // resize + HEIC support
        await imageDB.saveImage(busId, compressed);

        const rows = parseInt(document.getElementById('brw').value, 10);
        const perRow = parseInt(document.getElementById('bp').value, 10);

        const bus = {
            id: busId,
            name: document.getElementById('bn').value,
            reg: document.getElementById('br').value,
            type: document.getElementById('bt').value,
            capacity: rows * perRow,
            rows: rows,
            seatsPerRow: perRow,
            image: 'INDEXEDDB',
            status: document.getElementById('bs').value
        };

        const buses = db.get('buses');
        buses.push(bus);
        db.set('buses', buses);
        localStorage.setItem('new_bus_added', 'true');

        msg.className = 'msg ok';
        msg.innerText = '✅ Bus registered successfully! It is now live on the website. Next, schedule a trip for it so passengers can book.';
        form.reset();
        updateStats();
        renderAdminTables();
    } catch (err) {
        console.error(err);
        try { await imageDB.deleteImage(busId); } catch (x) {}
        msg.className = 'msg er';
        msg.innerText = '❌ ' + (err.name === 'QuotaExceededError'
            ? 'Storage is full. Remove some buses and try again.'
            : err.message || 'Could not save the bus.');
    }
}

function addTrip(e) {
    e.preventDefault();
    // Store county names in their standard spelling so searches always match
    const canon = (v) => COUNTIES.find(c => sameText(c, v)) || String(v).trim();
    const from = canon(document.getElementById('to_').value);
    const to = canon(document.getElementById('td').value);
    if (sameText(from, to)) { alert("Departure and Destination cannot be the same."); return; }
    if (!document.getElementById('tb').value) { alert("Please register a bus first."); return; }

    const trip = {
        id: 't' + Date.now(),
        from: from,
        to: to,
        busId: document.getElementById('tb').value,
        date: document.getElementById('tdt').value,
        time: document.getElementById('ttm').value,
        fare: document.getElementById('tf').value
    };

    const trips = db.get('trips');
    trips.push(trip);
    db.set('trips', trips);

    document.getElementById('tm').innerText = '✅ Trip scheduled successfully!';
    e.target.reset();
    updateStats();
    renderAdminTables();
}

function updateStats() {
    const statsDiv = document.getElementById('stats');
    if (!statsDiv) return;
    statsDiv.innerHTML = `
        <div class="stat-card"><h3>${db.get('buses').length}</h3><p>Registered Buses</p></div>
        <div class="stat-card"><h3>${db.get('trips').length}</h3><p>Scheduled Trips</p></div>
        <div class="stat-card"><h3>${db.get('bookings').length}</h3><p>Total Bookings</p></div>
    `;
}

function renderAdminTables() {
    const buses = db.get('buses');
    const trips = db.get('trips');
    const bookings = db.get('bookings');

    const busT = document.getElementById('busT');
    if (busT) {
        busT.innerHTML = `<tr><th>Name</th><th>Reg No.</th><th>Capacity</th><th>Status</th></tr>` +
            (buses.length ? buses.map(b => `<tr><td>${b.name}</td><td>${b.reg}</td><td>${b.capacity}</td><td>${b.status}</td></tr>`).join('') : '<tr><td colspan="4">No buses registered yet.</td></tr>');
    }

    const tb = document.getElementById('tb');
    if (tb) {
        tb.innerHTML = buses.length
            ? buses.map(b => `<option value="${b.id}">${b.name} (${b.reg})</option>`).join('')
            : '<option value="">-- Register a bus first --</option>';
    }

    const tripT = document.getElementById('tripT');
    if (tripT) {
        tripT.innerHTML = `<tr><th>From</th><th>To</th><th>Date</th><th>Time</th><th>Fare</th></tr>` +
            (trips.length ? trips.map(t => `<tr><td>${t.from}</td><td>${t.to}</td><td>${t.date}</td><td>${t.time}</td><td>KES ${t.fare}</td></tr>`).join('') : '<tr><td colspan="5">No trips scheduled yet.</td></tr>');
    }

    const bkT = document.getElementById('bkT');
    if (bkT) {
        bkT.innerHTML = `<tr><th>Ref</th><th>Passenger</th><th>Phone</th><th>Trip</th><th>Seat</th></tr>` +
            (bookings.length ? bookings.map(b => {
                const trip = trips.find(t => t.id === b.tripId) || { from: '?', to: '?' };
                return `<tr><td><b>${b.id}</b></td><td>${b.name}</td><td>${b.phone}</td><td>${trip.from} - ${trip.to}</td><td>${b.seat}</td></tr>`;
            }).join('') : '<tr><td colspan="5">No bookings yet.</td></tr>');
    }
}
