"""
LangGraph multi-agent travel planning pipeline.

Defines the agent graph: flight → hotel → itinerary → final
Each agent node updates the shared TravelState and can be streamed.
"""

import os
import json
from typing import TypedDict, Annotated
import operator

import psycopg
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.postgres import PostgresSaver
from langchain_core.messages import (
    AnyMessage,
    HumanMessage,
    AIMessage,
    SystemMessage,
)
from langchain_groq import ChatGroq
from dotenv import load_dotenv

from tools.tavily_tool import tavily_search
from tools.flight_tool import search_flights

# Load .env from project root or local dir
_root_env = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")
load_dotenv(_root_env)
load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

# ── LLM ──────────────────────────────────────────────────────────────────────
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
_primary_llm = ChatGroq(model=GROQ_MODEL, temperature=0.7)
_fallbacks = [
    ChatGroq(model="openai/gpt-oss-20b", temperature=0.7),
    ChatGroq(model="qwen/qwen3.8-27b", temperature=0.7),
]
llm = _primary_llm.with_fallbacks(_fallbacks)
# Uses a larger output allowance for generating complete structured travel plans.
_final_primary_llm = ChatGroq(
    model=GROQ_MODEL,
    temperature=0.2,
    max_tokens=8192,
)

_final_fallbacks = [
    ChatGroq(
        model="openai/gpt-oss-20b",
        temperature=0.2,
        max_tokens=8192,
    ),
    ChatGroq(
        model="qwen/qwen3.8-27b",
        temperature=0.2,
        max_tokens=8192,
    ),
]

final_llm = _final_primary_llm.with_fallbacks(_final_fallbacks)


# ── State ────────────────────────────────────────────────────────────────────
class TravelState(TypedDict):
    messages: Annotated[list[AnyMessage], operator.add]
    user_query: str
    flight_results: str
    hotel_results: str
    itinerary: str
    final_plan: dict
    llm_calls: int


# ── Agent Nodes ──────────────────────────────────────────────────────────────

def flight_agent(state: TravelState):
    """Search for flights and train options using AviationStack and Rail intelligence."""
    query = state["user_query"]
    transit_data = search_flights(query)
    return {
        "flight_results": transit_data,
        "messages": [AIMessage(content="Transit (flight & train) options fetched")],
        "llm_calls": state.get("llm_calls", 0) + 1,
    }


def hotel_agent(state: TravelState):
    """Search for hotels using Tavily web search."""
    query = f"Best hotels for {state['user_query']}"
    hotel_results = tavily_search(query)
    return {
        "hotel_results": hotel_results,
        "messages": [AIMessage(content="Hotel information fetched")],
        "llm_calls": state.get("llm_calls", 0) + 1,
    }


def itinerary_agent(state: TravelState):
    """Generate a detailed travel itinerary using Groq LLM."""
    prompt = f"""
Create a detailed, day-by-day travel itinerary.

User Query:
{state['user_query']}

Transit Options (Flights & Trains):
{state['flight_results']}

Hotel Results:
{state['hotel_results']}

Please include:
- Day-by-day schedule with activities
- Clear transit logistics whether the traveler arrives by flight or by train
- Recommended restaurants and local food
- Transportation tips between locations
- Estimated costs where possible
- Must-see attractions and hidden gems
"""
    response = llm.invoke([
        SystemMessage(content="You are an expert travel planner who creates detailed, practical itineraries with comprehensive transit options."),
        HumanMessage(content=prompt),
    ])
    return {
        "itinerary": response.content,
        "messages": [response],
        "llm_calls": state.get("llm_calls", 0) + 1,
    }

FINAL_PLAN_SCHEMA = {
    "title": "travel_plan",
    "type": "object",
    "properties": {
        "trip_overview": {
            "type": "object",
            "properties": {
                "destination": {"type": "string"},
                "duration": {"type": "string"},
                "travelers": {"type": "string"},
                "summary": {"type": "string"},
            },
            "required": ["destination", "duration", "travelers", "summary"],
            "additionalProperties": False,
        },
        "transportation": {
            "type": "object",
            "properties": {
                "flights": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "airline": {"type": "string"},
                            "route": {"type": "string"},
                            "departure": {"type": "string"},
                            "arrival": {"type": "string"},
                            "price": {"type": "string"},
                            "booking_url": {"type": "string"},
                        },
                        "required": [
                            "airline", "route", "departure",
                            "arrival", "price", "booking_url"
                        ],
                        "additionalProperties": False,
                    },
                },
                "trains": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "name": {"type": "string"},
                            "route": {"type": "string"},
                            "duration": {"type": "string"},
                            "price": {"type": "string"},
                            "booking_url": {"type": "string"},
                        },
                        "required": [
                            "name", "route", "duration",
                            "price", "booking_url"
                        ],
                        "additionalProperties": False,
                    },
                },
                "recommendation": {"type": "string"},
            },
            "required": ["flights", "trains", "recommendation"],
            "additionalProperties": False,
        },
        "hotels": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "location": {"type": "string"},
                    "price": {"type": "string"},
                    "rating": {"type": "string"},
                    "amenities": {"type": "array", "items": {"type": "string"}},
                    "booking_url": {"type": "string"},
                },
                "required": [
                    "name", "location", "price", "rating",
                    "amenities", "booking_url"
                ],
                "additionalProperties": False,
            },
        },
        "itinerary": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "day": {"type": "integer"},
                    "title": {"type": "string"},
                    "activities": {"type": "array", "items": {"type": "string"}},
                    "estimated_cost": {"type": "string"},
                },
                "required": ["day", "title", "activities", "estimated_cost"],
                "additionalProperties": False,
            },
        },
        "budget": {
            "type": "object",
            "properties": {
                "flight_based": {"type": "string"},
                "train_based": {"type": "string"},
                "currency": {"type": "string"},
            },
            "required": ["flight_based", "train_based", "currency"],
            "additionalProperties": False,
        },
        "travel_tips": {
            "type": "array",
            "items": {"type": "string"},
        },
    },
    "required": [
        "trip_overview", "transportation", "hotels",
        "itinerary", "budget", "travel_tips"
    ],
    "additionalProperties": False,
}

def final_agent(state: TravelState):
    """Combine agent research into a structured JSON travel plan for frontend rendering."""

    final_prompt = f"""
    Create a comprehensive travel plan using the research below.

    Return ONLY one valid JSON object. Do not use Markdown fences or add text outside JSON.

    Use exactly this structure:

    {{
    "trip_overview": {{
        "destination": "string",
        "duration": "string",
        "travelers": "string",
        "summary": "string"
    }},
    "transportation": {{
        "flights": [
        {{
            "airline": "string",
            "route": "string",
            "departure": "string",
            "arrival": "string",
            "price": "string",
            "booking_url": "string"
        }}
        ],
        "trains": [
        {{
            "name": "string",
            "route": "string",
            "duration": "string",
            "price": "string",
            "booking_url": "string"
        }}
        ],
        "recommendation": "string"
    }},
    "hotels": [
        {{
        "name": "string",
        "location": "string",
        "price": "string",
        "rating": "string",
        "amenities": ["string"],
        "booking_url": "string"
        }}
    ],
    "itinerary": [
        {{
        "day": 1,
        "title": "string",
        "activities": ["string"],
        "estimated_cost": "string"
        }}
    ],
    "budget": {{
        "flight_based": "string",
        "train_based": "string",
        "currency": "INR"
    }},
    "travel_tips": ["string"]
    }}

    Rules:
    - Use the supplied research; do not invent real flight schedules, prices, hotel availability or booking URLs.
    - Use "Not available" when a detail is missing.
    - Use empty arrays when no reliable options are found.
    - Keep estimated costs clearly identified as estimates.
    - Adapt the itinerary to the user's requested destination and duration.
    - Include both flight and train options when relevant.
    - Return valid JSON with the exact keys and types shown above.
    - Every property must be separated by a comma.
    - Use double quotes for all JSON keys and string values.
    - Never include trailing commas.
    - Escape quotation marks and special characters inside strings.
    - Do not include newline characters directly inside JSON string values.
    - Do not add comments or explanatory text.
    - Before responding, verify that the complete output can be parsed by Python json.loads().

    TRANSIT RESEARCH:
    {state['flight_results']}

    HOTEL RESEARCH:
    {state['hotel_results']}

    ITINERARY RESEARCH:
    {state['itinerary']}

    ORIGINAL USER REQUEST:
    {state['user_query']}
    """

    # Enforces the exact travel-plan schema using Groq's constrained JSON generation.
    structured_llm = final_llm.with_structured_output(
        FINAL_PLAN_SCHEMA,
        method="json_schema",
        strict=True,
    )

    final_plan = structured_llm.invoke([
        SystemMessage(
            content="You are a travel planning data assistant. Return accurate travel information."
        ),
        HumanMessage(content=final_prompt),
    ])

    # Extracts the JSON object from the LLM response and validates its syntax.
    # content = response.content.strip()
    # # Displays response size and token usage to diagnose possible output truncation.
    # print("\n📊 Final agent response length:", len(content))
    # print("📊 Final agent usage:", response.usage_metadata)
    # print("📊 Final agent response metadata:", response.response_metadata)
    # print("📊 Final agent ending:", repr(content[-300:]))

    # if content.startswith("```"):
    #     content = content.split("\n", 1)[1]
    #     content = content.rsplit("```", 1)[0].strip()

    # start = content.find("{")
    # end = content.rfind("}") + 1

    # if start == -1 or end <= start:
    #     raise ValueError("Final agent did not return a valid JSON object.")

    # try:
    #     final_plan = json.loads(content[start:end])
    # except json.JSONDecodeError as e:
    #     # Prints the exact location and nearby content when the LLM generates invalid JSON.
    #     print("\n❌ Invalid JSON generated by final_agent")
    #     print(f"Error: {e}")
    #     print(f"Line: {e.lineno}, Column: {e.colno}")
    #     # Displays raw characters around the parsing failure.
    #     print("\n🔍 Raw JSON around error:")
    #     print(repr(content[start:end][max(0, e.pos - 200):e.pos + 200]))

    #     lines = content[start:end].splitlines()
    #     error_line = e.lineno

    #     for i in range(max(0, error_line - 4), min(len(lines), error_line + 3)):
    #         print(f"{i + 1}: {lines[i]}")

    #     raise

    return {
        "final_plan": final_plan,
        "messages": [
            AIMessage(content=json.dumps(final_plan, ensure_ascii=False))
        ],
        "llm_calls": state.get("llm_calls", 0) + 1,
    }



from langgraph.checkpoint.memory import MemorySaver

# ── Graph Construction ──────────────────────────────────────────────────────

def build_graph():
    """Build and return the compiled LangGraph with persistent checkpointer."""
    graph = StateGraph(TravelState)

    graph.add_node("flight_agent", flight_agent)
    graph.add_node("hotel_agent", hotel_agent)
    graph.add_node("itinerary_agent", itinerary_agent)
    graph.add_node("final_agent", final_agent)

    graph.add_edge(START, "flight_agent")
    graph.add_edge("flight_agent", "hotel_agent")
    graph.add_edge("hotel_agent", "itinerary_agent")
    graph.add_edge("itinerary_agent", "final_agent")
    graph.add_edge("final_agent", END)

    checkpointer = None
    if DATABASE_URL:
        try:
            conn = psycopg.connect(DATABASE_URL, autocommit=True)
            checkpointer = PostgresSaver(conn)
            checkpointer.setup()
            print("✅ Connected to PostgreSQL for conversation persistence.")

        except Exception as e:
            print(f"⚠️ PostgreSQL connection not available ({e}). Falling back to in-memory checkpointer.")
            checkpointer = MemorySaver()
    else:
        print("ℹ️ DATABASE_URL not configured. Using in-memory checkpointer.")
        checkpointer = MemorySaver()

    return graph.compile(checkpointer=checkpointer)


# Module-level compiled app (created once on import)
app = build_graph()

