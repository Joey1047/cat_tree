// admin.html: one table row per event, cancelled ones too.
// Safe to call again to redraw: loadNav() and the table both start from empty.
async function initAdmin(){
    await loadNav();

    const tableBox = document.getElementById('admin_table_box');
    const rows = document.getElementById('events').tBodies[0];
    rows.replaceChildren();      // remove the old rows first, so a redraw never duplicates them

    let allEvents;
    try{
        allEvents = await callApi('/api/admin/events');
    }catch(err){
        tableBox.style.display = 'none';
        document.getElementById('new_event').style.display = 'none';
        if(err.status == 401 || err.status == 403){
            showMessage('Admins only: log in with an admin account.');
        }else{
            showMessage(err.message);
        }
        return;
    }

    if(allEvents.length === 0){
        const cell = rows.insertRow().insertCell();
        cell.setAttribute('colspan', '5');
        cell.setAttribute('class', 'empty_msg');
        cell.appendChild(document.createTextNode('No events yet.'));
        return;
    }

    for(const theEvent of allEvents){
        const onSale = (theEvent.status === 'on_sale');
        const row = rows.insertRow();
        if(!onSale){
            row.setAttribute('class', 'cancelled_row');
        }

        addCell(row, theEvent.title).setAttribute('class', 'title_col');
        addCell(row, formatDate(theEvent.date));

        const statusTag = document.createElement('span');
        if(onSale){
            statusTag.setAttribute('class', 'tag');
            statusTag.appendChild(document.createTextNode('On sale'));
        }else{
            statusTag.setAttribute('class', 'tag tag_cancelled');
            statusTag.appendChild(document.createTextNode('Cancelled'));
        }
        row.insertCell().appendChild(statusTag);

        const seats = addCell(row, theEvent.seatsLeft + ' / ' + theEvent.capacity);
        seats.setAttribute('class', (onSale && theEvent.seatsLeft === 0) ? 'seats_col sold_out' : 'seats_col');

        const actions = row.insertCell();
        actions.setAttribute('class', 'actions_col');
        if(onSale){
            const edit = document.createElement('a');
            edit.setAttribute('href', '/event_form.html?id=' + theEvent._id);
            edit.appendChild(document.createTextNode('Edit'));
            actions.appendChild(edit);

            // Pass only the id: a title with a quote in it would break the onclick string.
            const cancel = document.createElement('input');
            cancel.setAttribute('type', 'button');
            cancel.setAttribute('value', 'Cancel');
            cancel.setAttribute('class', 'danger_btn');
            cancel.setAttribute('onclick', "cancelEvent('" + theEvent._id + "')");
            actions.appendChild(cancel);
        }
    }
}

function addCell(row, text){
    const cell = row.insertCell();
    cell.appendChild(document.createTextNode(text));
    return cell;
}

async function cancelEvent(id){
    if(!confirm('Cancel this event? Existing tickets will not be refunded.')){
        return;
    }
    try{
        await callApi('/api/admin/events/' + id + '/cancel', {});
        showMessage('');
        await initAdmin();
    }catch(err){
        showMessage(err.message);
    }
}


// event_form.html: no ?id= means a new event; ?id= means edit that event
async function initEventForm(){
    const me = await loadNav();
    const id = getParam('id');
    const form = document.getElementById('event_form');

    if(me.role !== 'admin'){
        form.style.display = 'none';
        showMessage('Admins only: log in with an admin account.');
        return;
    }

    if(id === null){
        return;         // an empty form for a new event
    }

    document.getElementById('form_title').innerText = 'Edit event';
    document.getElementById('capacity_field').style.display = 'none';   // capacity can't change in v1

    let allEvents;
    try{
        allEvents = await callApi('/api/admin/events');
    }catch(err){
        form.style.display = 'none';
        showMessage(err.message);
        return;
    }

    const theEvent = allEvents.find(e => e._id === id);
    if(theEvent === undefined || theEvent.status !== 'on_sale'){
        form.style.display = 'none';
        showMessage('Event not found. Only events on sale can be edited.');
        return;
    }

    document.getElementById('title').value = theEvent.title;
    document.getElementById('description').value = theEvent.description;
    document.getElementById('venue').value = theEvent.venue;
    document.getElementById('price').value = (theEvent.priceCents / 100).toFixed(2);

    // datetime-local needs local time as YYYY-MM-DDTHH:mm (the line from the Build guide)
    const d = new Date(theEvent.date);
    document.getElementById('date').value =
        new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

async function saveEvent(){
    const id = getParam('id');
    const dateValue = document.getElementById('date').value;
    const priceValue = document.getElementById('price').value;
    const capacityValue = document.getElementById('capacity').value;

    // new Date('') can't be converted, so stop here with a clear message.
    if(dateValue === ''){
        showMessage('Pick a date.');
        return;
    }
    if(new Date(dateValue) < new Date()){
        showMessage('Pick a date in the future.');
        return;
    }
    // A number input gives '' when it's empty or not a number.
    if(priceValue === ''){
        showMessage('Enter a price.');
        return;
    }
    if(id === null && capacityValue === ''){
        showMessage('Enter the number of seats.');
        return;
    }

    const body = {
        'title': document.getElementById('title').value,
        'description': document.getElementById('description').value,
        'venue': document.getElementById('venue').value,
        'date': new Date(dateValue).toISOString(),
        'price': priceValue
    };

    const saveButton = document.getElementById('save');
    saveButton.disabled = true;     // a double click must not create the event twice

    try{
        if(id === null){
            body.capacity = capacityValue;
            await callApi('/api/admin/events', body);
        }else{
            await callApi('/api/admin/events/' + id, body, 'PUT');
        }
        window.location.href = '/admin.html';
    }catch(err){
        showMessage(err.message);
        saveButton.disabled = false;
    }
}
