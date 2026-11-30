// checkout.html keeps these between initCheckout() and the button clicks.
let countdownTimer = null;
let saleEventId = null;

// What checkout.html shows for a sale that is no longer held.
const STATUS_INFO = {
    'confirmed': {'title': 'Your ticket', 'tag': 'Confirmed', 'tagClass': 'tag tag_confirmed',
                  'text': 'This seat is yours. Find it any time in ', 'linkText': 'My tickets'},
    'released':  {'title': 'Seat released', 'tag': 'Released', 'tagClass': 'tag',
                  'text': 'You gave this seat back. ', 'linkText': 'Back to the event'},
    'expired':   {'title': 'Hold expired', 'tag': 'Expired', 'tagClass': 'tag',
                  'text': 'Your hold expired. ', 'linkText': 'Back to the event'}
};


// event.html: the "Hold a seat" button
async function holdSeat(){
    const holdButton = document.getElementById('hold_seat_btn');
    if(holdButton){
        holdButton.disabled = true;     // comfort only; the server stops double holds itself
    }

    try{
        const result = await callApi('/api/events/' + getParam('id') + '/hold', {});
        window.location.href = '/checkout.html?id=' + result.saleId;
    }catch(err){
        // 409 "You are already holding a seat." also sends the saleId: go to that hold
        if(err.data && err.data.saleId){
            window.location.href = '/checkout.html?id=' + err.data.saleId;
            return;
        }
        showMessage(err.message);
        if(holdButton){
            holdButton.disabled = false;
        }
    }
}


// checkout.html
async function initCheckout(){
    await loadNav();

    let sale;
    try{
        sale = await callApi('/api/sales/' + getParam('id'));
    }catch(err){
        // 401 (logged out) or 404 (no such hold, or someone else's): nothing to show
        document.getElementById('checkout_title').innerText = 'Checkout';
        document.getElementById('checkout_subtitle').style.display = 'none';
        document.getElementById('checkout_panel').style.display = 'none';
        showMessage(err.message);
        return;
    }

    saleEventId = sale.event._id;

    const saleBox = document.getElementById('sale');
    addDiv(saleBox, 'sale_title', sale.event.title);
    addDiv(saleBox, 'sale_info', sale.event.venue);
    addDiv(saleBox, 'sale_info', formatDate(sale.event.date));

    const price = addDiv(saleBox, 'sale_price', 'You pay ');
    const amount = document.createElement('span');
    amount.setAttribute('class', 'sale_amount');
    amount.appendChild(document.createTextNode(formatMoney(sale.priceCents)));
    price.appendChild(amount);

    if(sale.status !== 'held'){
        showSaleStatus(sale.status);
        return;
    }

    startCountdown(sale.secondsLeft);
}

// Not held any more: show the status, hide the buttons and the timer.
function showSaleStatus(status){
    const info = STATUS_INFO[status] ?? {'title': 'Checkout', 'tag': status, 'tagClass': 'tag',
                                         'text': '', 'linkText': 'Back to the event'};

    document.getElementById('checkout_title').innerText = info.title;
    document.getElementById('checkout_subtitle').style.display = 'none';
    document.getElementById('checkout_buttons').style.display = 'none';
    document.getElementById('timer_side').style.display = 'none';

    const saleBox = document.getElementById('sale');
    addDiv(saleBox, info.tagClass, info.tag);

    const line = addDiv(saleBox, 'sale_status_text', info.text);
    const link = document.createElement('a');
    if(status === 'confirmed'){
        link.setAttribute('href', '/tickets.html');
    }else{
        link.setAttribute('href', '/event.html?id=' + saleEventId);
    }
    link.appendChild(document.createTextNode(info.linkText));
    line.appendChild(link);
}

// 274 -> "4:34", 9 -> "0:09"
function formatSeconds(totalSeconds){
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes + ':' + String(seconds).padStart(2, '0');
}

// Counts down from the server's number, never from the browser's clock.
function startCountdown(secondsLeft){
    const fullBar = Math.max(secondsLeft, 1);     // the bar starts full when the page opens
    drawCountdown(secondsLeft, fullBar);

    // The hold can be past its deadline before the sweeper runs: secondsLeft is 0 then.
    if(secondsLeft <= 0){
        holdExpired();
        return;
    }

    countdownTimer = setInterval(function (){
        secondsLeft--;
        drawCountdown(secondsLeft, fullBar);
        if(secondsLeft <= 0){
            holdExpired();
        }
    }, 1000);
}

function drawCountdown(secondsLeft, fullBar){
    document.getElementById('countdown').innerText = formatSeconds(Math.max(0, secondsLeft));
    document.getElementById('timer_fill').style.width = Math.max(0, secondsLeft / fullBar * 100) + '%';
}

// The countdown is only for the user. The server checks the deadline again in confirm.
function holdExpired(){
    clearInterval(countdownTimer);
    document.getElementById('checkout_title').innerText = 'Hold expired';
    document.getElementById('checkout_subtitle').style.display = 'none';
    document.getElementById('countdown').innerText = '0:00';
    document.getElementById('timer_fill').style.width = '0%';
    document.getElementById('timer_side').classList.add('expired');
    document.getElementById('confirm').disabled = true;
    document.getElementById('release').style.display = 'none';

    showMessage('Your hold expired. ');
    const link = document.createElement('a');
    link.setAttribute('href', '/event.html?id=' + saleEventId);
    link.appendChild(document.createTextNode('Back to the event'));
    document.getElementById('message').appendChild(link);
}

function setCheckoutButtons(enabled){
    document.getElementById('confirm').disabled = !enabled;
    document.getElementById('release').disabled = !enabled;
}

async function confirmSale(){
    setCheckoutButtons(false);      // comfort only; the server also handles double clicks

    try{
        await callApi('/api/sales/' + getParam('id') + '/confirm', {});
        window.location.href = '/tickets.html';
    }catch(err){
        if(err.status == 409){          // already confirmed (a double click or a second tab)
            window.location.href = '/tickets.html';
        }else if(err.status == 410){    // expired or released
            holdExpired();
        }else{
            showMessage(err.message);
            setCheckoutButtons(true);
        }
    }
}

async function releaseSale(){
    setCheckoutButtons(false);

    try{
        await callApi('/api/sales/' + getParam('id') + '/release', {});
        window.location.href = '/event.html?id=' + saleEventId;
    }catch(err){
        showMessage(err.message);
        setCheckoutButtons(true);
    }
}


// tickets.html
async function initTickets(){
    const me = await loadNav();
    const ticketsBox = document.getElementById('tickets');

    if(!me.loggedIn){
        const box = addDiv(ticketsBox, 'empty_msg', 'Log in to see your tickets. ');
        addLinkTo(box, 'Log in', '/login.html');
        return;
    }

    let tickets;
    try{
        tickets = await callApi('/api/my-tickets');
    }catch(err){
        showMessage(err.message);
        return;
    }

    if(tickets.length === 0){
        const box = addDiv(ticketsBox, 'empty_msg', 'No tickets yet. ');
        addLinkTo(box, 'Find an event', '/home.html');
        return;
    }

    for(const ticket of tickets){
        const cancelled = (ticket.eventStatus == 'cancelled');
        const card = addDiv(ticketsBox, cancelled ? 'ticket_card ticket_cancelled' : 'ticket_card');

        const info = addDiv(card, 'ticket_info');
        addDiv(info, 'ticket_title', ticket.title ?? 'Event not found');
        addDiv(info, 'ticket_date', ticket.date ? formatDate(ticket.date) : '');
        if(cancelled){
            addDiv(info, 'tag tag_cancelled', 'Event cancelled');
        }else{
            addDiv(info, 'tag tag_confirmed', 'Confirmed');
        }

        const payment = addDiv(card, 'ticket_payment');
        addDiv(payment, 'ticket_price', 'Paid ' + formatMoney(ticket.priceCents));
        addDiv(payment, 'ticket_ref', ticket.paymentRef);
    }
}

function addLinkTo(parent, text, href){
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.appendChild(document.createTextNode(text));
    parent.appendChild(a);
    return a;
}
