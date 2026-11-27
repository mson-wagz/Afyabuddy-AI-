from dotenv import load_dotenv
load_dotenv()
import base64
from src.vision import assess
from src.coach import coach_turn

import requests
from flask import Flask, request, jsonify
from flask_cors import CORS
from src.clinic_search import find_nearby_clinics
from src.crew import Afyabuddy, detect_condition_from_input
from pydantic import BaseModel
from src.at_channels import register_africastalking


app = Flask(__name__)
CORS(app)

ai = Afyabuddy()


def get_json_body():
    return request.get_json(silent=True) or {}

class SMSRequest(BaseModel):
    message: str


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "running", "service": "AfyaBuddy API"}), 200


# 1. First aid instructions
@app.route("/api/first-aid-steps", methods=["POST"])
def first_aid_steps():
    data = get_json_body()

    situation = data.get("condition", "").strip()
    target_language = data.get("target_language", "en").strip()

    if not situation:
        return jsonify({"error": "Please describe the emergency or condition."}), 400

    try:
        result = ai.run_first_aid(situation, target_language)
        return jsonify(result), 200
    except Exception:
        app.logger.exception("First aid agent failed")
        return jsonify({"error": "Unable to generate first aid instructions."}), 500


# 2. Translation
@app.route("/api/translate", methods=["POST"])
def translate():
    data = get_json_body()

    text = data.get("text", "").strip()
    target_language = data.get("target_language", "").strip()

    if not text or not target_language:
        return jsonify({
            "error": "Both text and target_language are required."
        }), 400

    try:
        result = ai.run_translation(text, target_language)
        return jsonify({
            "translated_text": result,
            "target_language": target_language
        }), 200
    except Exception:
        app.logger.exception("Translation agent failed")
        return jsonify({"error": "Translation failed."}), 500


# 3. Nearby clinic finding
@app.route("/api/find-clinics", methods=["POST"])
def find_clinics():
    data = get_json_body()

    latitude = data.get("latitude")
    longitude = data.get("longitude")

    if latitude is None or longitude is None:
        return jsonify({
            "error": "Both latitude and longitude are required."
        }), 400

    try:
        latitude = float(latitude)
        longitude = float(longitude)

        if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
            return jsonify({"error": "Invalid coordinates."}), 400

        clinics = find_nearby_clinics(latitude, longitude)
        return jsonify({"clinics": clinics}), 200
    except (ValueError, TypeError):
        return jsonify({"error": "Latitude and longitude must be valid numbers."}), 400
    except requests.RequestException:
        app.logger.exception("Overpass request failed")
        return jsonify({"error": "Clinic search service unavailable."}), 502
    except Exception:
        app.logger.exception("Clinic finder failed")
        return jsonify({"error": "Unable to find nearby clinics."}), 500


# 4. Image analysis
@app.route("/api/image-analysis", methods=["POST"])
def image_analysis():
    if "image" not in request.files:
        return jsonify({
            "error": "Upload an image using the 'image' field."
        }), 400

    image = request.files["image"]

    if not image.filename:
        return jsonify({"error": "No image selected."}), 400

    # The current GemmaLLM adapter is text-only.
    # Do not claim to analyze an image until a vision model is integrated.
    return jsonify({
        "error": "Image analysis is not yet connected to a vision-capable model.",
        "status": "not_implemented"
    }), 501

@app.route("/api/assess-situation", methods=["POST"])
def assess_situation():
    data = get_json_body()
    description = (data.get("description") or "").strip()
    image_b64 = data.get("image_base64")
    language = data.get("language", "en")

    if not description and not image_b64:
        return jsonify({"error": "Provide a photo or a description."}), 400

    image_bytes = None
    if image_b64:
        try:
            image_bytes = base64.b64decode(image_b64, validate=True)
        except Exception:
            return jsonify({"error": "Invalid image data."}), 400

    return jsonify(assess(image_bytes, description, language)), 200

@app.route("/api/coach", methods=["POST"])
def coach():
    data = get_json_body()
    user_text = (data.get("text") or "").strip()
    image_b64 = data.get("image_base64")
    image_bytes = None
    if image_b64:
        try:
            image_bytes = base64.b64decode(image_b64, validate=True)
        except Exception:
            return jsonify({"error": "Invalid image data."}), 400
    if not user_text and not image_bytes:
        return jsonify({"error": "Nothing to respond to."}), 400
    return jsonify(coach_turn(data.get("history"), user_text, image_bytes, data.get("language", "en"))), 200

# 5. Situation analysis
@app.route("/api/situation-analysis", methods=["POST"])
def situation_analysis():
    data = get_json_body()

    situation = data.get("situation", "").strip()

    if not situation:
        return jsonify({
            "error": "Please provide a description of the situation."
        }), 400

    try:
        result = ai.run_real_time_analysis(situation)
        return jsonify({"result": result}), 200
    except Exception:
        app.logger.exception("Situation analysis failed")
        return jsonify({"error": "Unable to analyze the situation."}), 500

register_africastalking(app, ai)

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)