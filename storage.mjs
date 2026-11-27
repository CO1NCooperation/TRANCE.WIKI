import { readFile, writeFile, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const catalog = new URL('./.local/catalog.json', import.meta.url);
const etag = body => '"' + createHash('sha256').update(body).digest('hex') + '"';
export async function openStorage() {
  if (process.env.CATALOG_STORAGE !== 'r2') {
    return {
      async read() {
        const body = await readFile(catalog);
        return {body, version:etag(body)};
      },
      async write(body, version) {
        if ((await this.read()).version !== version) return null;
        await writeFile(new URL(catalog.href+'.tmp'), body);
        await rename(new URL(catalog.href+'.tmp'), catalog);
        return etag(body);
      }
    };
  }
  const {S3Client, GetObjectCommand, PutObjectCommand} = await import('@aws-sdk/client-s3');
  const client = new S3Client({region:'auto',endpoint:process.env.R2_ENDPOINT,forcePathStyle:true});
  const object = {Bucket:'trancelabelwiki',Key:'trance-label-atlas.json'};
  return {
    async read() {
      const response = await client.send(new GetObjectCommand(object));
      return {body:Buffer.from(await response.Body.transformToByteArray()),version:response.ETag};
    },
    async write(body,version) {
      try {
        const response = await client.send(new PutObjectCommand({...object,Body:body,ContentType:'application/json',IfMatch:version}));
        return response.ETag;
      } catch(err) {
        if ([409,412].includes(err.$metadata?.httpStatusCode)) return null;
        throw err;
      }
    }
  };
}
