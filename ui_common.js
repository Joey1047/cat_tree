async function callApi(url,body,method){
    if(method === undefined){
        method = (body === undefined) ? 'GET': 'POST';
    }
    let options = {'method' : method};

    if(body !== undefined) {
        options = {
            'method': method,
            'body' : JSON.stringify(body),
            'headers' : {'Content-Type' : 'application/json'},
        };
    }

    let response = await fetch(url, options);
    let data = null;
    try{
        data = await response.json();
    }catch(err){
        data = {'error': `The server did not answer with JSON (status ${response.status}).`}
    }
    if(!response.ok){
        const error = new Error(data.error);
        error.status = response.status;
        error.data = data;
        throw error;
    }
    
    return data;
}
      // PUT  → throws, status 400 "Invalid eventId"