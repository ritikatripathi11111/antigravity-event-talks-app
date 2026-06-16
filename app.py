import os
import re
import time
import requests
import xml.etree.ElementTree as ET
from flask import Flask, render_template, jsonify, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_DURATION = 300 # 5 minutes in-memory cache

_cache = {
    "data": None,
    "last_fetched": 0
}

def clean_html_to_text(html_content):
    if not html_content:
        return ""
    # Strip HTML tags
    cleanr = re.compile('<.*?>')
    cleantext = re.sub(cleanr, '', html_content)
    # Replace multiple spaces/newlines with a single space
    cleantext = re.sub(r'\s+', ' ', cleantext)
    return cleantext.strip()

def parse_entry_content(content_html):
    if not content_html:
        return []
    
    # Check if there are any h3 tags indicating item categories
    if not re.search(r'<h3>.*?</h3>', content_html, flags=re.DOTALL):
        return [{
            'type': 'Update',
            'body': content_html.strip()
        }]
        
    chunks = re.split(r'(<h3>.*?</h3>)', content_html, flags=re.DOTALL)
    items = []
    
    # If there is content before the first h3, capture it
    if chunks[0].strip():
        items.append({
            'type': 'Update',
            'body': chunks[0].strip()
        })
        
    for i in range(1, len(chunks), 2):
        header = chunks[i]
        body = chunks[i+1] if i+1 < len(chunks) else ""
        type_match = re.search(r'<h3>(.*?)</h3>', header, flags=re.DOTALL)
        item_type = type_match.group(1).strip() if type_match else "Update"
        body = body.strip()
        items.append({
            'type': item_type,
            'body': body
        })
    return items

def fetch_and_parse_feed():
    headers = {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
    response = requests.get(FEED_URL, headers=headers, timeout=15)
    response.raise_for_status()
    
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('atom:entry', ns)
    
    all_items = []
    item_counter = 0
    
    for entry in entries:
        title = entry.find('atom:title', ns).text # E.g. "June 15, 2026"
        updated = entry.find('atom:updated', ns).text # ISO string
        
        # Parse link
        link_elem = entry.find('atom:link', ns)
        link = ""
        if link_elem is not None:
            link = link_elem.attrib.get('href', '')
            
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        parsed_items = parse_entry_content(content_html)
        
        for item in parsed_items:
            body_text = clean_html_to_text(item['body'])
            item_id = f"item_{item_counter}"
            item_counter += 1
            
            # Map type to a standard category list if possible
            raw_type = item['type'].strip()
            norm_type = raw_type.capitalize()
            
            all_items.append({
                'id': item_id,
                'date': title,
                'updated': updated,
                'link': link,
                'type': norm_type,
                'body_html': item['body'],
                'body_text': body_text
            })
            
    return all_items

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or _cache['data'] is None or (now - _cache['last_fetched'] > CACHE_DURATION):
        try:
            notes = fetch_and_parse_feed()
            _cache['data'] = notes
            _cache['last_fetched'] = now
            return jsonify({
                'success': True,
                'source': 'network',
                'timestamp': now,
                'data': notes
            })
        except Exception as e:
            # If we fail but have cached data, return that with warning
            if _cache['data'] is not None:
                return jsonify({
                    'success': True,
                    'source': 'cache_fallback',
                    'error': str(e),
                    'timestamp': _cache['last_fetched'],
                    'data': _cache['data']
                })
            return jsonify({
                'success': False,
                'error': str(e)
            }), 500
    else:
        return jsonify({
            'success': True,
            'source': 'cache',
            'timestamp': _cache['last_fetched'],
            'data': _cache['data']
        })

if __name__ == '__main__':
    # Running on port 5000
    app.run(debug=True, host='0.0.0.0', port=5000)
