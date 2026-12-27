from datetime import date, datetime
from typing import Annotated

from pydantic import BaseModel, Field, model_validator

Identifier = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,100}$")]
NoteImage = Annotated[str, Field(
    max_length=1_400_000,
    pattern=r"^(?:/api/media/[a-f0-9]{64}\.(?:jpg|png|webp)|data:image/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+)$",
)]


class ItemDetails(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    location: str = Field(default="", max_length=160)
    purchased: date | None = None
    price: str = Field(default="", pattern=r"^(?:[0-9]{1,10}(?:\.[0-9]{1,2})?)?$")


class NoteVersion(BaseModel):
    version: Identifier


class NoteMutation(BaseModel):
    ifCurrent: NoteVersion | None = None


class NotePayload(NoteMutation):
    id: Identifier
    text: str = Field(default="", max_length=50000)
    images: list[NoteImage] = Field(default_factory=list, max_length=6)
    tags: list[Annotated[str, Field(max_length=32)]] = Field(default_factory=list, max_length=20)
    pinned: bool = False
    item: ItemDetails | None = None
    createdAt: datetime
    updatedAt: datetime
    version: Identifier

    @model_validator(mode="after")
    def validate_content(self):
        if not self.text.strip() and not self.images and not self.item:
            raise ValueError("请填写内容或添加图片")
        return self
