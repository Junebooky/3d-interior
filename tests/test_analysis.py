import unittest
from unittest.mock import patch
from tools.analyze import Listing, public_address, mm

class Metadata(unittest.TestCase):
    def test_details(self):
        page = Listing()
        page.feed("""<script type="application/ld+json">{"@graph":[{"@type":"Product",
        "name":"소파","brand":{"name":"Test"},"width":{"value":245,"unitCode":"CMT"},
        "height":"850mm","depth":930}]}</script>""")
        item = page.result()
        self.assertEqual((item['name'], item['brand'], item['w'], item['h'], item['d']), ('소파','Test',2450,850,None))
        self.assertIsNone(mm('240 x 90'))
    def test_private(self):
        with patch('socket.getaddrinfo',return_value=[(None,None,None,None,('127.0.0.1',443))]):
            with self.assertRaises(ValueError):
                public_address('www.example.com')
