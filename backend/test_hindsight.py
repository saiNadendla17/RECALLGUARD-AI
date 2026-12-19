import os
from dotenv import load_dotenv
from hindsight_client import Hindsight

load_dotenv()

client = Hindsight(
    base_url=os.getenv("HINDSIGHT_BASE_URL"),
    api_key=os.getenv("HINDSIGHT_API_KEY")
)

BANK_ID = "recallguard-ai"

try:
    bank = client.create_bank(
        bank_id=BANK_ID,
        name="RECALLGUARD-AI Memory",
        mission="Remember useful user information."
    )

    print("MEMORY BANK READY:", bank.bank_id)

    client.retain(
        bank_id=BANK_ID,
        content="RECALLGUARD-AI memory connection test successful."
    )

    print("MEMORY STORED")

    result = client.recall(
        bank_id=BANK_ID,
        query="What was the memory connection test about?"
    )

    print("MEMORY RESULTS:", result)

finally:
    client.close()