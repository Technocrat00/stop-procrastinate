import os
from pathlib import Path

from sarvamai import SarvamAI

for line in Path(".env").read_text().splitlines():
    name, separator, value = line.partition("=")
    if separator and name.strip() == "SARVAM_API_KEY" and value.strip():
        os.environ.setdefault("SARVAM_API_KEY", value.strip().strip("\"'"))

client = SarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])
response = client.chat.completions_v2(
    model="sarvam-105b-conversations",
    messages=[{"role": "user", "content": "Say hello in one short sentence."}],
)
print(response.choices[0].message.content)
