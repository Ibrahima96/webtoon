import cv2
import numpy as np
import os
import zipfile
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.responses import FileResponse
import uvicorn
import shutil
from typing import Optional

app = FastAPI()

def segment_webtoon(image_path: str, output_folder: str, min_gap_height: int = 50):
    """
    Segments a long vertical webtoon strip into individual panels.
    
    Args:
        image_path: Path to the input webtoon image.
        output_folder: Folder where segmented panels will be saved.
        min_gap_height: Minimum height of a gap (empty space) to be considered a cut point.
    """
    # Load image with memory optimization (using cv2.IMREAD_UNCHANGED)
    # For extremely large images, we might need to process in chunks, 
    # but for typical webtoons (up to 20k-30k px), standard loading is usually fine on modern systems.
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError("Could not load image.")

    # Convert to grayscale
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Apply binary thresholding (assuming white background)
    # We use inverse thresholding to make the background black (0) and content white (255)
    _, binary = cv2.threshold(gray, 240, 255, cv2.THRESH_BINARY_INV)

    # Horizontal projection: sum pixels along each row
    # Rows with sum 0 (or very low) are gaps
    horizontal_projection = np.sum(binary, axis=1)

    # Identify gap regions
    # A gap is a row where the sum is 0
    is_gap = horizontal_projection == 0
    
    # Find transitions between content and gaps
    # We look for sequences of gap rows that are at least min_gap_height long
    height = img.shape[0]
    cuts = [0]
    
    in_gap = False
    gap_start = 0
    
    for y in range(height):
        if is_gap[y]:
            if not in_gap:
                in_gap = True
                gap_start = y
        else:
            if in_gap:
                in_gap = False
                gap_end = y
                gap_height = gap_end - gap_start
                if gap_height >= min_gap_height:
                    # We found a significant gap, cut in the middle of it
                    mid_cut = gap_start + (gap_height // 2)
                    cuts.append(mid_cut)
    
    cuts.append(height)

    # Export panels
    if not os.path.exists(output_folder):
        os.makedirs(output_folder)

    panel_paths = []
    for i in range(len(cuts) - 1):
        y_start = cuts[i]
        y_end = cuts[i+1]
        
        # Extract panel
        panel = img[y_start:y_end, :]
        
        # Optional: Crop horizontal margins if they are empty
        # This helps if the webtoon has wide white borders
        panel_gray = cv2.cvtColor(panel, cv2.COLOR_BGR2GRAY)
        _, panel_binary = cv2.threshold(panel_gray, 240, 255, cv2.THRESH_BINARY_INV)
        
        # Vertical projection to find horizontal bounds
        vertical_projection = np.sum(panel_binary, axis=0)
        content_indices = np.where(vertical_projection > 0)[0]
        
        if len(content_indices) > 0:
            x_start = content_indices[0]
            x_end = content_indices[-1]
            panel = panel[:, x_start:x_end]

        # Save panel
        panel_filename = f"panel_{i+1:03d}.jpg"
        panel_path = os.path.join(output_folder, panel_filename)
        cv2.imwrite(panel_path, panel, [cv2.IMWRITE_JPEG_QUALITY, 95])
        panel_paths.append(panel_path)
        
    return panel_paths

@app.post("/segment")
async def segment_api(
    file: UploadFile = File(...), 
    min_gap_height: int = Form(50)
):
    # Create temp directory
    temp_dir = "temp_processing"
    if os.path.exists(temp_dir):
        shutil.rmtree(temp_dir)
    os.makedirs(temp_dir)
    
    # Save uploaded file
    input_path = os.path.join(temp_dir, file.filename)
    with open(input_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Process
    output_folder = os.path.join(temp_dir, "panels")
    try:
        segment_webtoon(input_path, output_folder, min_gap_height)
        
        # Zip the results
        zip_path = os.path.join(temp_dir, "panels.zip")
        with zipfile.ZipFile(zip_path, 'w') as zipf:
            for root, _, files in os.walk(output_folder):
                for f in files:
                    zipf.write(os.path.join(root, f), f)
        
        return FileResponse(zip_path, media_type="application/zip", filename="panels.zip")
    except Exception as e:
        return {"error": str(e)}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
